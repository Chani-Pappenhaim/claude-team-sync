import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { ChatEntry, DirectConversation, LocalStore, TeamChat } from '../app/ports.ts';
import type { Channel } from '../core/channel.ts';
import { ChatError } from '../core/errors.ts';
import { cleanText, detailsSchema, type Details } from '../core/message.ts';
import type { Person } from '../core/team.ts';
import { callSlack, RateLimitError } from './slack-api.ts';
import type { SlackSession } from './slack-session.ts';

const EVENT = 'team_sync';
const SLACKBOT = 'USLACKBOT';
const HUMAN_SUBTYPES = [undefined, 'thread_broadcast', 'file_share', 'me_message'];
const REJECTED_TOKEN = ['token_expired', 'invalid_auth', 'token_revoked'];

const channel = z
  .object({ id: z.string(), creator: z.string(), created: z.number(), purpose: z.object({ value: z.string(), creator: z.string() }) })
  .transform((c): Channel => ({ id: c.id, creator: c.creator, createdAt: c.created, purpose: c.purpose.value, purposeSetBy: c.purpose.creator }));
const person = z.object({
  id: z.string(),
  name: z.string(),
  deleted: z.boolean().optional(),
  is_bot: z.boolean().optional(),
  profile: z.object({ display_name: z.string().optional(), real_name: z.string().optional() }),
});
const message = z.object({
  ts: z.string(),
  user: z.string().optional(),
  text: z.string().default(''),
  subtype: z.string().optional(),
  thread_ts: z.string().optional(),
  reply_count: z.number().optional(),
  latest_reply: z.string().optional(),
  metadata: z.object({ event_type: z.string(), event_payload: z.unknown() }).optional(),
});
type SlackMessage = z.infer<typeof message>;
const cursor = z.object({ response_metadata: z.object({ next_cursor: z.string().optional() }).optional() });

/** Keeps characters that Slack treats as commands, such as a mention of everyone, as plain text. */
export const toSlackText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Turns Slack's links and mentions into plain text. */
export function fromSlackText(text: string): string {
  const plain = text.replace(/<([^<>|]+)(?:\|([^<>]*))?>/g, (_, target: string, label?: string) => {
    if (target.startsWith('!')) return `@${target.slice(1).split('^')[0]}`;
    if (/^[@#]/.test(target)) return target.startsWith('#') && label ? `#${label}` : target;
    return label && label !== target ? `${label} (${target})` : target;
  });
  return cleanText(plain.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'));
}

function toPerson(raw: z.infer<typeof person>): Person | null {
  if (raw.is_bot || raw.deleted || raw.id === SLACKBOT) return null;
  return { id: raw.id, handle: raw.name, name: raw.profile.display_name || raw.profile.real_name || raw.name };
}

function toEntry(raw: SlackMessage): ChatEntry | null {
  if (!raw.user || !HUMAN_SUBTYPES.includes(raw.subtype)) return null;
  const details = raw.metadata?.event_type === EVENT ? detailsSchema.safeParse(raw.metadata.event_payload).data : undefined;
  return {
    ts: raw.ts,
    author: raw.user,
    text: fromSlackText(raw.text),
    details: details ?? null,
    threadTs: raw.thread_ts && raw.thread_ts !== raw.ts ? raw.thread_ts : null,
    thread: raw.reply_count ? `${raw.reply_count}:${raw.latest_reply ?? ''}` : null,
  };
}

const toEntries = (raw: SlackMessage[]) => raw.map(toEntry).filter((e): e is ChatEntry => e !== null);

/** Carries the team's messages through Slack, always as the signed-in person herself. */
export class SlackChat implements TeamChat {
  private readonly parts: { session: Pick<SlackSession, 'token'>; local: LocalStore; site: string; timeoutMs?: number };

  constructor(parts: SlackChat['parts']) {
    this.parts = parts;
  }

  async whoAmI(): Promise<{ user: string; workspace: string; workspaceName: string }> {
    const found = z.object({ user_id: z.string(), team_id: z.string(), team: z.string() }).parse(await this.call('auth.test'));
    return { user: found.user_id, workspace: found.team_id, workspaceName: found.team };
  }

  async signOut(): Promise<void> {
    await this.call('auth.revoke');
  }

  myChannels(): Promise<Channel[]> {
    return this.pages('users.conversations', { types: 'private_channel', exclude_archived: 'true' }, z.object({ channels: z.array(channel) }), (p) => p.channels);
  }

  async channel(id: string): Promise<Channel> {
    return z.object({ channel }).parse(await this.call('conversations.info', { channel: id })).channel;
  }

  async createChannel(name: string): Promise<Channel> {
    const create = async (wanted: string) =>
      z.object({ channel }).parse(await this.call('conversations.create', { name: wanted, is_private: 'true' })).channel;
    try {
      return await create(name);
    } catch (error) {
      if (!(error instanceof ChatError && error.code === 'name_taken')) throw error;
      return create(`${name}-${randomInt(1000, 10_000)}`);
    }
  }

  async setPurpose(id: string, purpose: string): Promise<void> {
    await this.call('conversations.setPurpose', { channel: id, purpose });
  }

  memberIds(conversation: string): Promise<string[]> {
    return this.pages('conversations.members', { channel: conversation }, z.object({ members: z.array(z.string()) }), (p) => p.members);
  }

  async person(id: string): Promise<Person | null> {
    return toPerson(z.object({ user: person }).parse(await this.call('users.info', { user: id })).user);
  }

  async people(): Promise<Person[]> {
    const found = await this.pages('users.list', {}, z.object({ members: z.array(person) }), (p) => p.members);
    return found.map(toPerson).filter((p): p is Person => p !== null);
  }

  async addToChannel(id: string, user: string): Promise<void> {
    await this.call('conversations.invite', { channel: id, users: user });
  }

  async removeFromChannel(id: string, user: string): Promise<void> {
    await this.call('conversations.kick', { channel: id, user });
  }

  async directConversations(): Promise<DirectConversation[]> {
    const page = z.object({ channels: z.array(z.object({ id: z.string(), user: z.string().optional() })) });
    const found = await this.pages('users.conversations', { types: 'im,mpim', exclude_archived: 'true' }, page, (p) => p.channels);
    return found.map((c) => ({ id: c.id, person: c.user ?? null }));
  }

  async openDirect(people: string[]): Promise<string> {
    const opened = z.object({ channel: z.object({ id: z.string() }) });
    return opened.parse(await this.call('conversations.open', { users: people.join(',') })).channel.id;
  }

  async history(conversation: string, { since, limit }: { since: string; limit: number }) {
    const page = z.object({ messages: z.array(message), has_more: z.boolean().optional() });
    const params = { channel: conversation, oldest: since, limit: String(limit), include_all_metadata: 'true' };
    const found = page.parse(await this.call('conversations.history', params));
    return { entries: toEntries(found.messages), hasMore: found.has_more ?? false };
  }

  async thread(conversation: string, ts: string): Promise<ChatEntry[]> {
    const params = { channel: conversation, ts, include_all_metadata: 'true' };
    const found = await this.pages('conversations.replies', params, z.object({ messages: z.array(message) }), (p) => p.messages);
    return toEntries(found).filter((e) => e.ts !== ts);
  }

  async post(conversation: string, { text, details, threadTs }: { text: string; details: Details; threadTs?: string }): Promise<ChatEntry> {
    const answer = await this.call('chat.postMessage', {
      channel: conversation,
      text: toSlackText(text),
      metadata: JSON.stringify({ event_type: EVENT, event_payload: details }),
      ...(threadTs && { thread_ts: threadTs, reply_broadcast: 'true' }),
    });
    const sent = z.object({ ts: z.string(), message: z.object({ user: z.string() }) }).parse(answer);
    return { ts: sent.ts, author: sent.message.user, text, details, threadTs: threadTs ?? null, thread: null };
  }

  async remove(conversation: string, ts: string): Promise<void> {
    await this.call('chat.delete', { channel: conversation, ts });
  }

  private async pages<P, T>(method: string, params: Record<string, string>, page: z.ZodType<P>, itemsOf: (page: P) => T[]): Promise<T[]> {
    const items: T[] = [];
    for (let next = ''; ; ) {
      const answer = await this.call(method, { ...params, limit: '200', ...(next && { cursor: next }) });
      items.push(...itemsOf(page.parse(answer)));
      next = cursor.parse(answer).response_metadata?.next_cursor ?? '';
      if (!next) return items;
    }
  }

  private async call(method: string, params: Record<string, string> = {}): Promise<unknown> {
    const { session, local, site, timeoutMs } = this.parts;
    const pauseName = `pauses/${method}`;
    const pausedFor = (local.read<number>(pauseName) ?? 0) - Date.now();
    if (pausedFor > 0) throw new RateLimitError(pausedFor);
    const send = (token: string) => callSlack({ site, method, params, token, ...(timeoutMs && { timeoutMs }) });
    const token = await session.token();
    try {
      return await send(token);
    } catch (error) {
      if (error instanceof RateLimitError) local.write(pauseName, Date.now() + error.retryAfterMs);
      if (error instanceof ChatError && REJECTED_TOKEN.includes(error.code)) return send(await session.token(token));
      throw error;
    }
  }
}
