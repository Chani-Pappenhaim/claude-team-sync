import { scopeOf, type ChatEntry, type LocalStore, type Project, type Settings, type TeamChat } from './ports.ts';

const HISTORY_MS = 30 * 24 * 60 * 60_000;
const FIRST_LIMIT = 500;
const LIMIT = 100;
const THREADS_PER_ROUND = 5;
/** Answers in an older thread could be missed, because only recent messages are checked for new answers. */
const OPEN_THREAD_MS = 14 * 24 * 60 * 60_000;
const OPEN_THREADS = LIMIT / 2;
/** An edit inside a thread is not visible from outside, so a busy thread is brought again from time to time. */
const BUSY_THREAD_MS = 60 * 60_000;
const BRING_AGAIN_MS = 5 * 60_000;

interface Thread {
  /** The state of the thread when its answers were brought. */
  state: string;
  answers: ChatEntry[];
  broughtAt?: number;
}

interface Saved {
  /** The people in a private channel for some of the team, or null for the project's channel. */
  people: string[] | null;
  fetchedAt: number;
  entries: ChatEntry[];
  threads: Record<string, Thread>;
}

export interface Located {
  conversation: string;
  people: string[] | null;
  entry: ChatEntry;
}

export const secondsOf = (ts: string) => Number(ts.split('.')[0]);

function mayHaveEdits({ answers, broughtAt = 0 }: Thread): boolean {
  const latest = answers.at(-1);
  return latest !== undefined && Date.now() - secondsOf(latest.ts) * 1000 < BUSY_THREAD_MS && Date.now() - broughtAt >= BRING_AGAIN_MS;
}

/** Keeps a local copy of the conversations that belong to one project. */
export class Conversations {
  private readonly context: { chat: TeamChat; local: LocalStore; settings: Settings; project: Project };
  private readonly folder: string;

  constructor(context: Conversations['context']) {
    this.context = context;
    this.folder = `messages/${scopeOf(context.settings, context.project)}`;
  }

  fetchedAt(conversation: string): number {
    return this.saved(conversation)?.fetchedAt ?? 0;
  }

  /** Everything in the local copy, oldest first. */
  all(): Located[] {
    const found = this.context.local.names(this.folder).flatMap((name) => {
      const conversation = name.slice(this.folder.length + 1);
      const { people, entries, threads } = this.saved(conversation)!;
      const unique = new Map([...Object.values(threads).flatMap((t) => t.answers), ...entries].map((e) => [e.ts, e]));
      return [...unique.values()].map((entry) => ({ conversation, people, entry }));
    });
    return found.sort((a, b) => (a.entry.ts < b.entry.ts ? -1 : 1));
  }

  /** Brings what is new, changed or deleted. */
  async update(conversation: string, people: string[] | null): Promise<void> {
    const { chat, local } = this.context;
    const saved = this.saved(conversation) ?? { people, fetchedAt: 0, entries: [], threads: {} };
    // Marked before asking, so that other windows do not ask for the same.
    local.write(this.file(conversation), { ...saved, fetchedAt: Date.now() });
    const since = `${Math.floor((Date.now() - HISTORY_MS) / 1000)}.000000`;
    const { entries, hasMore } = await chat.history(conversation, { since, limit: saved.entries.length > 0 ? LIMIT : FIRST_LIMIT });
    const oldest = entries.reduce((min, e) => (e.ts < min ? e.ts : min), hasMore ? '9' : since);
    const earlier = hasMore ? saved.entries.filter((e) => e.ts < oldest && e.ts > since) : [];
    const kept = [...earlier, ...entries];
    const threads = await this.bringThreads(conversation, kept, saved.threads);
    local.write(this.file(conversation), { people, fetchedAt: Date.now(), entries: kept, threads } satisfies Saved);
    local.prune(this.folder);
  }

  /** Whether everyone will still notice a new answer in the thread of this message. */
  isOpenThread(conversation: string, ts: string): boolean {
    const newer = this.saved(conversation)?.entries.filter((e) => e.threadTs === null && e.ts > ts).length ?? 0;
    return newer < OPEN_THREADS && Date.now() - secondsOf(ts) * 1000 < OPEN_THREAD_MS;
  }

  add(conversation: string, people: string[] | null, entry: ChatEntry): void {
    const saved = this.saved(conversation) ?? { people, fetchedAt: 0, entries: [], threads: {} };
    this.context.local.write(this.file(conversation), { ...saved, entries: [...saved.entries, entry] });
  }

  drop(conversation: string, ts: string): void {
    this.change(conversation, (entries) => entries.filter((e) => e.ts !== ts));
  }

  replace(conversation: string, entry: ChatEntry): void {
    this.change(conversation, (entries) => entries.map((e) => (e.ts === entry.ts ? entry : e)));
  }

  private change(conversation: string, changed: (entries: ChatEntry[]) => ChatEntry[]): void {
    const saved = this.saved(conversation);
    if (!saved) return;
    const threads = Object.fromEntries(Object.entries(saved.threads).map(([root, t]) => [root, { ...t, answers: changed(t.answers) }]));
    this.context.local.write(this.file(conversation), { ...saved, entries: changed(saved.entries), threads });
  }

  /** Removes conversations that no longer belong to the team from the local copy. */
  keepOnly(conversations: string[]): void {
    for (const name of this.context.local.names(this.folder)) {
      if (!conversations.includes(name.slice(this.folder.length + 1))) this.context.local.remove(name);
    }
  }

  private async bringThreads(conversation: string, entries: ChatEntry[], known: Record<string, Thread>): Promise<Record<string, Thread>> {
    const threads: Record<string, Thread> = {};
    const changed: ChatEntry[] = [];
    const again: ChatEntry[] = [];
    for (const entry of entries.filter((e) => e.thread)) {
      const thread = known[entry.ts];
      if (thread) threads[entry.ts] = thread;
      if (thread?.state !== entry.thread) changed.push(entry);
      else if (mayHaveEdits(thread)) again.push(entry);
    }
    for (const { ts, thread } of [...changed.reverse(), ...again.reverse()].slice(0, THREADS_PER_ROUND)) {
      threads[ts] = { state: thread!, answers: await this.context.chat.thread(conversation, ts), broughtAt: Date.now() };
    }
    return threads;
  }

  private saved(conversation: string): Saved | null {
    return this.context.local.read<Saved>(this.file(conversation));
  }

  private file(conversation: string): string {
    return `${this.folder}/${conversation}`;
  }
}
