import type { SharedFile } from '../core/attachment.ts';
import { channelNameFor, describeRoom } from '../core/channel.ts';
import { UserError } from '../core/errors.ts';
import { addLabel, cleanText, EVERYONE, isForEveryone, MAX_TEXT, removeLabel, type Details, type MessageKind } from '../core/message.ts';
import { requireLead, resolveRecipients, taggedIn, type Member } from '../core/team.ts';
import { Conversations, secondsOf, type Located } from './conversations.ts';
import { scopeOf, type Attachment } from './ports.ts';
import { findRooms, openRoom, type Room, type RoomKind } from './rooms.ts';
import type { Roster, TeamContext } from './roster.ts';

const LEAD_KINDS: MessageKind[] = ['task', 'notice'];
const MAX_NAMED = 8;
const ROOMS_FRESH_MS = 60_000;

export interface TeamMessage {
  id: string;
  kind: MessageKind;
  author: string;
  authorName: string;
  to: string[];
  replyTo: string | null;
  sentAt: string;
  /** When its text was last changed, or null. */
  editedAt: string | null;
  text: string;
  isPrivate: boolean;
  /** Teammates that the text tags. */
  tagged: string[];
  /** Whether it is meant for the tagged teammates and not for this person. */
  isForOthers: boolean;
  files: SharedFile[];
}

export interface SyncOptions {
  /** Conversations checked more recently than this are skipped. */
  olderThanMs?: number;
  /** How many private channels to check at most, longest waiting first. */
  rooms?: number;
}

interface Rooms {
  fetchedAt: number;
  list: Room[];
}

const idOf = ({ conversation, entry }: Located) => `${conversation}-${entry.ts}`;

/** Sends and reads the messages of one project. */
export class Messenger {
  private readonly context: TeamContext & { roster: Roster };
  private readonly conversations: Conversations;
  private readonly roomsName: string;

  constructor(context: Messenger['context']) {
    this.context = context;
    this.conversations = new Conversations(context);
    this.roomsName = `rooms/${scopeOf(context.settings, context.project)}`;
  }

  /** Turns names into the ids of teammates, looking again when a name is not known yet. */
  async recipients(names: string[]): Promise<string[]> {
    const { roster, settings } = this.context;
    try {
      return resolveRecipients(await roster.members(), names, settings.user);
    } catch {
      return resolveRecipients(await roster.refresh(), names, settings.user);
    }
  }

  /** The people who would see an answer to this message. */
  async audienceOf(id: string): Promise<string[]> {
    const { people } = await this.find(id);
    return people ? people.filter((p) => p !== this.context.settings.user) : [EVERYONE];
  }

  async send(kind: MessageKind, recipients: string[], text: string, channelName: string | null = null): Promise<TeamMessage> {
    const { roster, settings } = this.context;
    if (LEAD_KINDS.includes(kind)) {
      requireLead(await roster.refresh(), settings.user, kind === 'task' ? 'assign tasks' : 'pin a notice');
    }
    const to = await this.recipients(recipients);
    const checked = this.check(text);
    if (isForEveryone(to)) return this.post(kind, { id: await roster.channelId(), people: null }, checked);
    return this.post(kind, await this.openRoom(to, channelName), checked);
  }

  /** Sends files, with or without a text, as one message. */
  async sendFiles(recipients: string[], text: string, files: Attachment[], channelName: string | null = null): Promise<void> {
    const to = await this.recipients(recipients);
    const { id, people } = isForEveryone(to) ? { id: await this.context.roster.channelId(), people: null } : await this.openRoom(to, channelName);
    await this.context.chat.share(id, { text: cleanText(text) && this.check(text), files });
    // It was sent, even if reading it back fails.
    await this.conversations.update(id, people).catch(() => {});
  }

  async filesOf(id: string): Promise<SharedFile[]> {
    return (await this.find(id)).entry.files ?? [];
  }

  /**
   * Answers where the original was written: privately when it was private, and to everyone otherwise.
   * The answer goes into the thread of the original, or is a new message when that thread is old.
   */
  async reply(id: string, text: string): Promise<TeamMessage> {
    const { conversation, people, entry } = await this.find(id);
    await this.checkPeople(conversation, people);
    const threadTs = entry.threadTs ?? entry.ts;
    const isOpen = this.conversations.isOpenThread(conversation, threadTs);
    return this.post('answer', { id: conversation, people }, this.check(text), { replyTo: id, ...(isOpen && { threadTs }) });
  }

  /** The current text of the person's own message, if it can be edited. */
  async editable(id: string): Promise<string> {
    const located = await this.find(id);
    const { entry } = located;
    if (entry.author !== this.context.settings.user) throw new UserError('Only the author can edit a message. This one was written by someone else.');
    if (entry.details?.kind === 'status') throw new UserError('A status is changed with set_status.');
    if (entry.files?.length) throw new UserError('A message with files cannot be edited here. The user can edit it in Slack, or delete it and send it again.');
    return this.describe(located, this.context.roster.known()).text;
  }

  /** Changes the text of the person's own message. Its kind and recipients stay. */
  async edit(id: string, rawText: string): Promise<TeamMessage> {
    await this.editable(id);
    const located = await this.find(id);
    const { conversation, people, entry } = located;
    const { chat, project, roster } = this.context;
    await this.checkPeople(conversation, people);
    const { details } = entry;
    const text = details?.project === project.id ? addLabel(this.check(rawText), details.kind, people && project.name) : this.check(rawText);
    const changed = { ...entry, text, editedAt: await chat.edit(conversation, entry.ts, text) };
    this.conversations.replace(conversation, changed);
    return this.describe({ ...located, entry: changed }, roster.known());
  }

  /** An empty text clears the status. */
  async setStatus(rawText: string): Promise<void> {
    const isCleared = cleanText(rawText) === '';
    const channel = { id: await this.context.roster.channelId(), people: null };
    await this.post('status', channel, isCleared ? '—' : this.check(rawText), { isCleared });
  }

  async remove(id: string): Promise<void> {
    const { conversation, entry } = await this.find(id);
    const { chat, roster, settings } = this.context;
    if (entry.author !== settings.user) requireLead(await roster.refresh(), settings.user, "delete a teammate's message");
    await chat.remove(conversation, entry.ts);
    this.conversations.drop(conversation, entry.ts);
  }

  /** Brings news from the project's channel and from its private channels. No other channel is ever read. */
  async sync({ olderThanMs = 0, rooms: limit = Infinity }: SyncOptions = {}): Promise<void> {
    const channel = await this.context.roster.channelId();
    const isDue = (id: string) => Date.now() - this.conversations.fetchedAt(id) >= olderThanMs;
    if (isDue(channel)) await this.conversations.update(channel, null);
    const rooms = await this.teamRooms(limit === Infinity ? olderThanMs : ROOMS_FRESH_MS);
    this.conversations.keepOnly([channel, ...rooms.map((r) => r.id)]);
    const waiting = rooms
      .filter((r) => isDue(r.id))
      .sort((a, b) => this.conversations.fetchedAt(a.id) - this.conversations.fetchedAt(b.id));
    for (const { id, people } of waiting.slice(0, limit)) await this.conversations.update(id, people);
  }

  /** Everything this person may see in this project, oldest first, from the local copy. */
  messages(): TeamMessage[] {
    const members = this.context.roster.known();
    const all = this.conversations.all();
    const authors = new Map(all.map((l) => [idOf(l), l.entry.author]));
    return all.map((located) => this.describe(located, members, authors));
  }

  private async find(id: string): Promise<Located> {
    const known = () => this.conversations.all().find((l) => idOf(l) === id);
    if (!known()) await this.sync();
    const found = known();
    if (!found) throw new UserError(`There is no message ${id} in this project.`);
    return found;
  }

  /** Refuses to write in a private channel that other people joined or left since the user was shown who is there. */
  private async checkPeople(conversation: string, people: string[] | null): Promise<void> {
    if (!people || (await this.context.chat.memberIds(conversation)).sort().join() === people.join()) return;
    await this.sync();
    throw new UserError('Nothing was sent, because the people in this private channel have changed. Show the user who is in it now and ask again.');
  }

  private check(rawText: string): string {
    const text = cleanText(rawText);
    if (!text) throw new UserError('The message is empty.');
    if (text.length > MAX_TEXT) throw new UserError(`The message is too long (${text.length} characters, up to ${MAX_TEXT} allowed).`);
    return text;
  }

  private async post(
    kind: MessageKind, { id, people }: { id: string; people: string[] | null }, text: string,
    { threadTs, replyTo, isCleared }: { threadTs?: string; replyTo?: string; isCleared?: boolean } = {},
  ): Promise<TeamMessage> {
    const { chat, project, roster } = this.context;
    const details: Details = { v: 1, kind, project: project.id, ...(replyTo && { replyTo }), ...(isCleared && { isCleared }) };
    const entry = await chat.post(id, { text: addLabel(text, kind, people && project.name), details, ...(threadTs && { threadTs }) });
    this.conversations.add(id, people, entry);
    return this.describe({ conversation: id, people, entry }, roster.known());
  }

  private describe(located: Located, members: Member[], authors = new Map<string, string>()): TeamMessage {
    const { conversation, people, entry } = located;
    const details = entry.details?.project === this.context.project.id ? entry.details : null;
    const author = members.find((m) => m.id === entry.author);
    const kind = details?.kind ?? (entry.threadTs ? 'answer' : 'message');
    const names = (text: string) => text.replace(/@([UW][A-Z0-9]+)/g, (all, id: string) => {
      const mentioned = members.find((m) => m.id === id);
      return mentioned ? `@${mentioned.name}` : all;
    });
    const text = details?.isCleared ? '' : names(details ? removeLabel(entry.text) : entry.text);
    const tagged = taggedIn(entry.text, members).map((m) => m.id).filter((id) => id !== entry.author);
    const replyTo = details?.replyTo ?? (entry.threadTs && `${conversation}-${entry.threadTs}`);
    const { user } = this.context.settings;
    // Someone outside a private channel is only mentioned. A task and an answer have an addressee of their own.
    const isAddressed = (people !== null && kind === 'task') || (replyTo !== null && authors.get(replyTo) === user);
    const calledUpon = tagged.filter((id) => !people || people.includes(id));
    return {
      id: idOf(located),
      // Anyone can mark her own message as a task in Slack, but only a lead's mark counts.
      kind: LEAD_KINDS.includes(kind) && !author?.isLead ? 'message' : kind,
      author: entry.author,
      authorName: author?.name ?? entry.author,
      to: people ? people.filter((id) => id !== entry.author) : [EVERYONE],
      replyTo,
      sentAt: new Date(secondsOf(entry.ts) * 1000).toISOString(),
      editedAt: entry.editedAt ? new Date(Number(entry.editedAt) * 1000).toISOString() : null,
      text,
      isPrivate: people !== null,
      tagged,
      isForOthers: calledUpon.length > 0 && !calledUpon.includes(user) && !isAddressed,
      files: entry.files ?? [],
    };
  }

  private get roomKind(): RoomKind {
    const { project } = this.context;
    return { mark: describeRoom(project), name: channelNameFor(project.name) };
  }

  private async openRoom(to: string[], channelName: string | null): Promise<Room> {
    if (to.length > MAX_NAMED) throw new UserError(`A private message can go to up to ${MAX_NAMED} people. Write to everyone instead.`);
    const { chat, local, settings } = this.context;
    const room = await openRoom(chat, this.roomKind, settings.user, to, channelName);
    const saved = local.read<Rooms>(this.roomsName) ?? { fetchedAt: 0, list: [] };
    if (!saved.list.some((r) => r.id === room.id)) local.write(this.roomsName, { ...saved, list: [...saved.list, room] });
    return room;
  }

  /** Private channels of this project in which every person is on the team. */
  private async teamRooms(freshMs: number): Promise<Room[]> {
    const { chat, local, roster } = this.context;
    const saved = local.read<Rooms>(this.roomsName);
    const isFresh = saved && Date.now() - saved.fetchedAt < freshMs;
    const list = isFresh ? saved.list : await findRooms(chat, this.roomKind);
    if (!isFresh) local.write(this.roomsName, { fetchedAt: Date.now(), list } satisfies Rooms);
    const team = roster.known().map((m) => m.id);
    return list.filter(({ people }) => people.length > 1 && people.every((id) => team.includes(id)));
  }
}
