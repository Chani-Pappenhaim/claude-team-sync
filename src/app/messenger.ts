import { UserError } from '../core/errors.ts';
import {
  cleanText, decodeEnvelope, encodeBody, encryptionContext, EVERYONE, isAddressedTo, isForEveryone, MAX_TEXT, signedContent,
  type MessageKind, type StoredEntry,
} from '../core/message.ts';
import { requireLead, resolveRecipients, type Member } from '../core/team.ts';
import type { Cryptography, Keys, LocalStore, Project, Settings, TeamStore } from './ports.ts';
import type { Roster } from './roster.ts';

const HISTORY_MS = 30 * 24 * 60 * 60_000;
const LEAD_KINDS: MessageKind[] = ['task', 'notice'];

interface Cache {
  repository: string;
  fetchedAt: number;
  entries: StoredEntry[];
}

export interface TeamMessage {
  id: number;
  kind: MessageKind;
  author: string;
  authorName: string;
  to: string[];
  replyTo: number | null;
  sentAt: string;
  /** Null when this computer cannot open the encrypted text. */
  text: string | null;
  isPrivate: boolean;
  /** False when the message was changed after it was sent, or its author cannot be confirmed. */
  isAuthentic: boolean;
}

export interface MessengerContext {
  store: TeamStore;
  local: LocalStore;
  crypto: Cryptography;
  roster: Roster;
  settings: Settings;
  project: Project;
}

/** Sends and reads the messages of one project. */
export class Messenger {
  private readonly context: MessengerContext;
  private readonly cacheName: string;

  constructor(context: MessengerContext) {
    this.context = context;
    this.cacheName = `messages/${encodeURIComponent(context.project.id)}`;
  }

  async send(kind: MessageKind, recipients: string[], text: string, replyTo?: number): Promise<TeamMessage> {
    const { roster, settings } = this.context;
    let members = await roster.members();
    if (LEAD_KINDS.includes(kind)) {
      members = await roster.refresh();
      requireLead(members, settings.login, kind === 'task' ? 'assign tasks' : 'pin a notice');
    }
    let to: string[];
    try {
      to = resolveRecipients(members, recipients, settings.login);
    } catch {
      members = await roster.refresh();
      to = resolveRecipients(members, recipients, settings.login);
    }
    return this.post(kind, to, text, members, replyTo);
  }

  /** Answers privately when the original was private, and to everyone otherwise. */
  async reply(id: number, text: string): Promise<TeamMessage> {
    const original = await this.find(id);
    const { login } = this.context.settings;
    const others = [...new Set([original.author, ...original.to])].filter((l) => l !== login);
    return this.send('answer', original.isPrivate ? others : [EVERYONE], text, id);
  }

  setStatus(text: string): Promise<TeamMessage> {
    return this.send('status', [EVERYONE], text);
  }

  async remove(id: number): Promise<void> {
    const message = await this.find(id);
    const { store, roster, settings, local } = this.context;
    if (message.author !== settings.login) requireLead(await roster.refresh(), settings.login, "delete a teammate's message");
    await store.remove(id);
    const cache = this.cache();
    local.write(this.cacheName, { ...cache, entries: cache.entries.filter((e) => e.id !== id) });
  }

  /** Brings new entries. A full refresh also notices deleted ones. */
  async sync(full = false): Promise<void> {
    const cache = this.cache();
    const windowStart = new Date(Date.now() - HISTORY_MS).toISOString();
    const latest = cache.entries.reduce((max, e) => (e.updatedAt > max ? e.updatedAt : max), windowStart);
    const incoming = await this.context.store.messages(this.context.project.id, full ? windowStart : latest);
    this.keep(full ? [] : this.cache().entries, incoming, Date.now());
  }

  async syncIfOlderThan(ms: number): Promise<void> {
    if (Date.now() - this.cache().fetchedAt > ms) await this.sync();
  }

  /** Everything this person may see, oldest first, from the local copy. */
  messages(): TeamMessage[] {
    const members = this.context.roster.known();
    const { login } = this.context.settings;
    return this.cache()
      .entries.map((entry) => this.open(entry, members))
      .filter((m): m is TeamMessage => m !== null && (m.author === login || isAddressedTo(m.to, login)));
  }

  private async find(id: number): Promise<TeamMessage> {
    const known = () => this.messages().find((m) => m.id === id);
    if (!known()) await this.sync(true);
    const message = known();
    if (!message) throw new UserError(`There is no message number ${id} in this project.`);
    return message;
  }

  private async post(kind: MessageKind, to: string[], rawText: string, members: Member[], replyTo?: number): Promise<TeamMessage> {
    const { store, crypto, settings, project, local } = this.context;
    const text = cleanText(rawText);
    if (!text && kind !== 'status') throw new UserError('The message is empty.');
    if (text.length > MAX_TEXT) throw new UserError(`The message is too long (${text.length} characters, up to ${MAX_TEXT} allowed).`);
    const keys = this.keys();
    const readers = members.filter((m) => to.includes(m.login));
    const changed = readers.filter((m) => m.keyChanged);
    if (changed.length > 0) {
      const names = changed.map((m) => m.name).join(', ');
      throw new UserError(`The security key of ${names} has changed, usually because of a new computer. Nothing was sent. Confirm with ${names} outside this tool, then use trust_new_key.`);
    }
    const isPrivate = !isForEveryone(to);
    const self = { login: settings.login, encryptionKey: keys.encryption.publicKey };
    const envelope = {
      v: 1 as const,
      type: 'message' as const,
      kind,
      project: project.id,
      to,
      ...(replyTo !== undefined && { replyTo }),
      sentAt: new Date().toISOString(),
      ...(isPrivate && { box: crypto.encrypt(text, [...readers, self], encryptionContext(settings.login, project.id, to)) }),
    };
    const signature = crypto.sign(signedContent(settings.login, envelope, text), keys.signing.privateKey);
    const visible = isPrivate ? `🔒 Private message for ${readers.map((m) => m.name).join(', ')}` : text;
    const entry = await store.append(project.id, encodeBody({ ...envelope, signature }, visible));
    this.keep(this.cache().entries, [entry], this.cache().fetchedAt);
    local.prune('messages');
    return this.open(entry, members)!;
  }

  private open(entry: StoredEntry, members: Member[]): TeamMessage | null {
    const decoded = decodeEnvelope(entry.body);
    if (!decoded || decoded.details.project !== this.context.project.id) return null;
    const { details: envelope, text } = decoded;
    const { crypto, roster, settings } = this.context;
    const author = members.find((m) => m.login === entry.author);
    const content = signedContent(entry.author, envelope, text);
    const demoted = LEAD_KINDS.includes(envelope.kind) && !author?.isLead;
    return {
      id: entry.id,
      kind: demoted ? 'message' : envelope.kind,
      author: entry.author,
      authorName: author?.name ?? entry.author,
      to: envelope.to,
      replyTo: envelope.replyTo ?? null,
      sentAt: entry.createdAt,
      text: envelope.box
        ? crypto.decrypt(envelope.box, settings.login, this.keys().encryption.privateKey, encryptionContext(entry.author, envelope.project, envelope.to))
        : text,
      isPrivate: !!envelope.box,
      isAuthentic: roster.signingKeys(entry.author).some((key) => crypto.verify(content, envelope.signature, key)),
    };
  }

  private keys(): Keys {
    const keys = this.context.local.read<Keys>('keys');
    if (!keys) throw new UserError('The security keys are missing on this computer. Run the team-sync setup again.');
    return keys;
  }

  private cache(): Cache {
    const { local, settings } = this.context;
    const cache = local.read<Cache>(this.cacheName);
    return cache?.repository === settings.repository ? cache : { repository: settings.repository, fetchedAt: 0, entries: [] };
  }

  private keep(current: StoredEntry[], incoming: StoredEntry[], fetchedAt: number): void {
    const { local, settings } = this.context;
    const merged = new Map([...current, ...incoming].map((e) => [e.id, e]));
    const entries = [...merged.values()].sort((a, b) => a.id - b.id);
    local.write(this.cacheName, { repository: settings.repository, fetchedAt, entries } satisfies Cache);
  }
}
