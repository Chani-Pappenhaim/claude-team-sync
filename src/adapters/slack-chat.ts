import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { Attachment, ChatEntry, LocalStore, TeamChat } from '../app/ports.ts';
import { MAX_FILE_BYTES, safeName, type SharedFile } from '../core/attachment.ts';
import type { Channel } from '../core/channel.ts';
import { ChatError, UserError } from '../core/errors.ts';
import { cleanText, detailsSchema, type Details } from '../core/message.ts';
import type { Person } from '../core/team.ts';
import { callSlack, downloadFile, RateLimitError, uploadFile } from './slack-api.ts';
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
const file = z.object({
  id: z.string(),
  name: z.string().nullish(),
  size: z.number().optional(),
  mode: z.string().optional(),
  is_external: z.boolean().optional(),
  url_private_download: z.string().optional(),
  url_private: z.string().optional(),
});
const GONE = ['tombstone', 'hidden_by_limit'];
const message = z.object({
  ts: z.string(),
  user: z.string().optional(),
  text: z.string().default(''),
  subtype: z.string().optional(),
  thread_ts: z.string().optional(),
  reply_count: z.number().optional(),
  latest_reply: z.string().optional(),
  files: z.array(file).optional(),
  edited: z.object({ ts: z.string() }).optional(),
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

const toFile = (raw: z.infer<typeof file>): SharedFile => ({
  id: raw.id,
  name: safeName(raw.name ?? 'file'),
  size: raw.size ?? 0,
  url: raw.is_external ? null : (raw.url_private_download ?? raw.url_private ?? null),
});

function toEntry(raw: SlackMessage): ChatEntry | null {
  if (!raw.user || !HUMAN_SUBTYPES.includes(raw.subtype)) return null;
  const details = raw.metadata?.event_type === EVENT ? detailsSchema.safeParse(raw.metadata.event_payload).data : undefined;
  return {
    ts: raw.ts,
    author: raw.user,
    text: fromSlackText(raw.text),
    details: details ?? null,
    threadTs: raw.thread_ts && raw.thread_ts !== raw.ts ? raw.thread_ts : null,
    thread: raw.reply_count ? `${raw.reply_count}:${raw.latest_reply ?? ''}:files` : null,
    files: (raw.files ?? []).filter((f) => !GONE.includes(f.mode ?? '')).map(toFile),
    ...(raw.edited && { editedAt: raw.edited.ts }),
  };
}

const toEntries = (raw: SlackMessage[]) => raw.map(toEntry).filter((e): e is ChatEntry => e !== null);

/** Carries the team's messages through Slack, always as the signed-in person herself. */
export class SlackChat implements TeamChat {
  private readonly parts: { session: Pick<SlackSession, 'token'>; local: LocalStore; site: string; workspace: string; timeoutMs?: number };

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

  async createChannel(name: string, isChosen: boolean): Promise<Channel> {
    const create = async (wanted: string) =>
      z.object({ channel }).parse(await this.call('conversations.create', { name: wanted, is_private: 'true' })).channel;
    try {
      return await create(name);
    } catch (error) {
      if (!(error instanceof ChatError && error.code === 'name_taken')) throw error;
      if (isChosen) throw new UserError(`Slack already has a channel called "${name}", so nothing was opened or sent. Ask the user for another name.`);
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

  async addToChannel(id: string, people: string[]): Promise<void> {
    await this.call('conversations.invite', { channel: id, users: people.join(',') });
  }

  async removeFromChannel(id: string, user: string): Promise<void> {
    await this.call('conversations.kick', { channel: id, user });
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

  /** The files wait unseen until all of them arrived, and then appear in one message. */
  async share(conversation: string, { text, files }: { text: string; files: Attachment[] }): Promise<void> {
    const sent: { id: string; title: string }[] = [];
    for (const { name, bytes } of files) {
      const place = z.object({ upload_url: z.string(), file_id: z.string() })
        .parse(await this.call('files.getUploadURLExternal', { filename: name, length: String(bytes.length) }));
      await uploadFile(this.parts.site, place.upload_url, bytes);
      sent.push({ id: place.file_id, title: name });
    }
    await this.call('files.completeUploadExternal', { files: JSON.stringify(sent), channel_id: conversation, ...(text && { initial_comment: toSlackText(text) }) });
  }

  async download({ url, size }: SharedFile): Promise<Uint8Array> {
    if (!url) throw new UserError('This file is not kept in Slack, so it is not opened here. The user can open it from the message in Slack.');
    if (size > MAX_FILE_BYTES) throw new UserError('The file is too large to open here. The user can open it in Slack.');
    const bytes = await downloadFile(this.parts.site, url, await this.parts.session.token(), MAX_FILE_BYTES);
    // A sign-in or blocking page may come instead of the file.
    if (size > 0 && bytes.length !== size) throw new UserError('Something else came instead of the file. The content filter may block it. The user can try to open it in Slack.');
    return bytes;
  }

  /** What the plugin recorded beside the text stays as it was. */
  async edit(conversation: string, ts: string, text: string): Promise<string> {
    const answer = await this.call('chat.update', { channel: conversation, ts, text: toSlackText(text) });
    const { message: updated } = z.object({ message: z.object({ edited: z.object({ ts: z.string() }).optional() }).optional() }).parse(answer);
    return updated?.edited?.ts ?? `${Math.floor(Date.now() / 1000)}.000000`;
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
    const { session, local, site, workspace, timeoutMs } = this.parts;
    const pauseName = `pauses/${workspace}-${method}`;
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
