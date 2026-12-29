import { createHash } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

type Params = Record<string, string>;
export interface FakeFile { id: string; name: string; size: number; mode?: string; is_external?: boolean; url_private_download?: string }
export interface FakeMessage { ts: string; user: string; text: string; subtype?: string; thread_ts?: string; edited?: { ts: string }; files?: FakeFile[]; metadata?: { event_type: string; event_payload: any } }
interface Conversation { id: string; type: 'private_channel' | 'im' | 'mpim'; name: string; creator: string; created: number; members: string[]; purpose: { value: string; creator: string }; messages: FakeMessage[] }

class Refusal extends Error {}

/** A small in-memory Slack workspace. Unless signed in through the browser, a person's token is her id. */
export class FakeSlack {
  users = [
    { id: 'ULEA', name: 'lea', profile: { display_name: 'לאה' } },
    { id: 'URACHEL', name: 'rachel', profile: { display_name: 'רחל' } },
    { id: 'USARA', name: 'sara', profile: { display_name: 'שרה' } },
    { id: 'UNOA', name: 'noa', profile: { display_name: '', real_name: 'נועה' } },
    { id: 'UBOT', name: 'helper', is_bot: true, profile: { real_name: 'Helper' } },
    { id: 'UGONE', name: 'gone', deleted: true, profile: { real_name: 'עזבה' } },
  ] as { id: string; name: string; is_bot?: boolean; deleted?: boolean; profile: { display_name?: string; real_name?: string } }[];
  workspace = { id: 'T1', name: 'הצוות שלנו' };
  conversations: Conversation[] = [];
  admins = new Set<string>();
  calls: { method: string; params: Params; user: string }[] = [];
  /** Refuses the next request to a method. */
  refuseNext = new Map<string, string>();
  /** The content of every file, by its id. */
  files = new Map<string, { name: string; bytes: Buffer }>();
  tokens = new Map<string, string>();
  pageSize = 200;
  tokenSeconds = 43_200;
  private refreshKeys = new Map<string, string>();
  private codes = new Map<string, { user: string; challenge: string; redirect: string; scope: string }>();
  private count = 0;
  private address = '';
  private server = http.createServer((req, res) => void this.handle(req, res));

  async start(port = 0): Promise<string> {
    await new Promise<void>((done) => this.server.listen(port, '127.0.0.1', done));
    this.address = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this.address;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((done) => this.server.close(done));
  }

  get port() {
    return Number(new URL(this.address).port);
  }

  get channel() {
    return this.conversations.find((c) => c.type === 'private_channel')!;
  }

  callsTo(method: string) {
    return this.calls.filter((c) => c.method === method);
  }

  /** Writes as if the person typed in Slack itself. */
  type(conversation: Conversation, user: string, text: string, more: Partial<FakeMessage> = {}): FakeMessage {
    const message = { ts: `${Math.floor(Date.now() / 1000)}.${String(++this.count).padStart(6, '0')}`, user, text, ...more };
    conversation.messages.push(message);
    return message;
  }

  /** Writes a message with a file as if the person sent it from Slack itself. */
  typeFile(conversation: Conversation, user: string, name: string, content: string, text = '', more: Partial<FakeFile> = {}): FakeMessage {
    const id = `F${++this.count}`;
    this.files.set(id, { name, bytes: Buffer.from(content) });
    return this.type(conversation, user, text, { subtype: 'file_share', files: [{ ...this.fileInfo(id), ...more }] });
  }

  private fileInfo(id: string): FakeFile {
    const { name, bytes } = this.files.get(id)!;
    return { id, name, size: bytes.length, url_private_download: `${this.address}/files/${id}` };
  }

  direct(...members: string[]): Conversation {
    const sorted = [...members].sort();
    const found = this.conversations.find((c) => c.type !== 'private_channel' && c.members.join() === sorted.join());
    return found ?? this.addConversation(members.length > 2 ? 'mpim' : 'im', '', members[0]!, sorted);
  }

  /** The private channel that the plugin opened for exactly these people. */
  room(...members: string[]): Conversation {
    const isRoom = (c: Conversation) => /^team-sync (private|request)/.test(c.purpose.value);
    return this.conversations.find((c) => isRoom(c) && [...c.members].sort().join() === [...members].sort().join())!;
  }

  addConversation(type: Conversation['type'], name: string, creator: string, members: string[]): Conversation {
    const conversation = { id: `${type === 'im' ? 'D' : 'G'}${++this.count}`, type, name, creator, created: ++this.count, members, purpose: { value: '', creator: '' }, messages: [] };
    this.conversations.push(conversation);
    return conversation;
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const bytes = Buffer.concat(chunks);
    const body = bytes.toString();
    const url = new URL(req.url!, this.address);
    const [, place, id = ''] = url.pathname.split('/');
    if (place === 'upload') {
      this.files.get(id)!.bytes = bytes;
      return void res.end('OK');
    }
    if (place === 'files') {
      const isKnown = this.users.some((u) => `Bearer ${u.id}` === req.headers.authorization) || this.tokens.has((req.headers.authorization ?? '').replace('Bearer ', ''));
      return void (isKnown ? res.end(this.files.get(id)!.bytes) : res.writeHead(302, { location: '/login' }).end());
    }
    if (url.pathname === '/oauth/v2/authorize') return this.authorize(url.searchParams, res);
    const method = url.pathname.replace('/api/', '');
    const params = Object.fromEntries(new URLSearchParams(body));
    const token = (req.headers.authorization ?? '').replace('Bearer ', '');
    const user = this.tokens.get(token) ?? (this.users.some((u) => u.id === token) ? token : '');
    this.calls.push({ method, params, user });
    const refusal = this.refuseNext.get(method);
    this.refuseNext.delete(method);
    if (refusal === 'ratelimited') return void res.writeHead(429, { 'retry-after': '30' }).end();
    let answer: object;
    try {
      if (refusal) throw new Refusal(refusal);
      if (!user && method !== 'oauth.v2.access') throw new Refusal('invalid_auth');
      answer = { ok: true, ...this.answer(method, params, user, token) };
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      answer = { ok: false, error: error.message };
    }
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
  }

  private authorize(query: URLSearchParams, res: http.ServerResponse) {
    const code = `code-${++this.count}`;
    const redirect = query.get('redirect_uri')!;
    this.codes.set(code, { user: query.get('test_user')!, challenge: query.get('code_challenge')!, redirect, scope: query.get('user_scope')! });
    res.writeHead(302, { location: `${redirect}?${new URLSearchParams({ code, state: query.get('state')! })}` }).end();
  }

  issueTokens(user: string) {
    const [access, refresh] = [`access-${++this.count}`, `refresh-${++this.count}`];
    this.tokens.set(access, user);
    this.refreshKeys.set(refresh, user);
    return { id: user, access_token: access, refresh_token: refresh, expires_in: this.tokenSeconds };
  }

  private answer(method: string, p: Params, user: string, token: string): object {
    const person = (id: string) => this.users.find((u) => u.id === id) ?? this.refuse('user_not_found');
    const mine = (id = p.channel) => {
      const found = this.conversations.find((c) => c.id === id && c.members.includes(user)) ?? this.refuse('channel_not_found');
      return found.type === 'private_channel' ? found : this.refuse('missing_scope');
    };
    const page = <T>(items: T[]) => {
      const start = Number(p.cursor ?? 0);
      const end = start + Math.min(Number(p.limit), this.pageSize);
      return { items: items.slice(start, end), response_metadata: { next_cursor: end < items.length ? String(end) : '' } };
    };
    const info = (c: Conversation) => ({ id: c.id, creator: c.creator, created: c.created, purpose: c.purpose });
    const withThread = (c: Conversation, m: FakeMessage) => {
      const answers = c.messages.filter((a) => a.thread_ts === m.ts && a.ts !== m.ts);
      return { ...m, ...(answers.length > 0 && { thread_ts: m.ts, reply_count: answers.length, latest_reply: answers.at(-1)!.ts }), ...(p.include_all_metadata !== 'true' && { metadata: undefined }) };
    };
    switch (method) {
      case 'oauth.v2.access': {
        if (p.client_secret) this.refuse('secret_not_expected');
        if (p.grant_type === 'refresh_token') {
          const owner = this.refreshKeys.get(p.refresh_token!) ?? this.refuse('invalid_refresh_token');
          this.refreshKeys.delete(p.refresh_token!);
          return { authed_user: this.issueTokens(owner) };
        }
        const code = this.codes.get(p.code!) ?? this.refuse('invalid_code');
        this.codes.delete(p.code!);
        const challenge = createHash('sha256').update(p.code_verifier!).digest('base64url');
        if (challenge !== code.challenge || p.redirect_uri !== code.redirect) this.refuse('invalid_code');
        return { authed_user: { ...this.issueTokens(code.user), scope: code.scope } };
      }
      case 'auth.test': return { user_id: user, team_id: this.workspace.id, team: this.workspace.name };
      case 'auth.revoke': return { revoked: this.tokens.delete(token) };
      case 'users.info': return { user: person(p.user!) };
      case 'users.list': {
        const { items, ...rest } = page(this.users);
        return { members: items, ...rest };
      }
      case 'users.conversations': {
        if (p.types !== 'private_channel') this.refuse('missing_scope');
        const { items, ...rest } = page(this.conversations.filter((c) => p.types!.split(',').includes(c.type) && c.members.includes(user)));
        return { channels: items.map(info), ...rest };
      }
      case 'conversations.info': return { channel: info(mine()) };
      case 'conversations.create': {
        if (this.conversations.some((c) => c.name === p.name)) this.refuse('name_taken');
        return { channel: info(this.addConversation('private_channel', p.name!, user, [user])) };
      }
      case 'conversations.setPurpose': mine().purpose = { value: p.purpose!, creator: user }; return {};
      case 'conversations.members': {
        const { items, ...rest } = page(mine().members);
        return { members: items, ...rest };
      }
      case 'conversations.invite': mine().members.push(...p.users!.split(',').map((id) => person(id).id)); return {};
      case 'conversations.kick': {
        const c = mine();
        c.members = c.members.filter((m) => m !== p.user);
        return {};
      }
      case 'conversations.history': {
        const c = mine();
        const visible = c.messages.filter((m) => m.ts > p.oldest! && (!m.thread_ts || m.subtype === 'thread_broadcast')).reverse();
        return { messages: visible.slice(0, Number(p.limit)).map((m) => withThread(c, m)), has_more: visible.length > Number(p.limit) };
      }
      case 'conversations.replies': {
        const c = mine();
        const { items, ...rest } = page(c.messages.filter((m) => m.ts === p.ts || m.thread_ts === p.ts));
        return { messages: items.map((m) => withThread(c, m)), ...rest };
      }
      case 'chat.postMessage': {
        const more = { metadata: JSON.parse(p.metadata!), ...(p.thread_ts && { thread_ts: p.thread_ts, ...(p.reply_broadcast === 'true' && { subtype: 'thread_broadcast' }) }) };
        const message = this.type(mine(), user, p.text!, more);
        return { ts: message.ts, message };
      }
      case 'files.getUploadURLExternal': {
        const id = `F${++this.count}`;
        this.files.set(id, { name: p.filename!, bytes: Buffer.alloc(0) });
        return { upload_url: `${this.address}/upload/${id}`, file_id: id };
      }
      case 'files.completeUploadExternal': {
        const sent = (JSON.parse(p.files!) as { id: string }[]).map(({ id }) => this.fileInfo(id));
        this.type(mine(p.channel_id), user, p.initial_comment ?? '', { subtype: 'file_share', files: sent });
        return { files: sent.map(({ id }) => ({ id })) };
      }
      case 'chat.update': {
        const message = mine().messages.find((m) => m.ts === p.ts) ?? this.refuse('message_not_found');
        if (message.user !== user) this.refuse('cant_update_message');
        message.text = p.text!;
        message.edited = { ts: `${Math.floor(Date.now() / 1000)}.${String(++this.count).padStart(6, '0')}` };
        return { ts: message.ts, message };
      }
      case 'chat.delete': {
        const c = mine();
        const message = c.messages.find((m) => m.ts === p.ts) ?? this.refuse('message_not_found');
        if (message.user !== user && !this.admins.has(user)) this.refuse('cant_delete_message');
        c.messages = c.messages.filter((m) => m !== message);
        return {};
      }
      default: return this.refuse('unknown_method');
    }
  }

  private refuse(reason: string): never {
    throw new Refusal(reason);
  }
}
