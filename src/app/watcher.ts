import type { LocalStore } from './ports.ts';
import type { Inbox } from './inbox.ts';
import type { Messenger, TeamMessage } from './messenger.ts';
import type { Roster } from './roster.ts';

const FULL_SYNC_EVERY = 20;

export type Notify = (messages: TeamMessage[]) => void;

/** Checks for new messages and announces each one once per computer. */
export class Watcher {
  private readonly parts: { roster: Roster; messenger: Messenger; inbox: Inbox; local: LocalStore; login: string };
  private readonly notify: Notify;
  private lastId: number | null = null;
  private rounds = 0;

  constructor(parts: Watcher['parts'], notify: Notify) {
    this.parts = parts;
    this.notify = notify;
  }

  async check(): Promise<void> {
    const { roster, messenger, inbox, local, login } = this.parts;
    this.lastId ??= inbox.lastShown();
    await roster.members();
    await messenger.sync(this.rounds++ % FULL_SYNC_EVERY === 0);
    const messages = messenger.messages();
    const seenUpTo = this.lastId;
    this.lastId = Math.max(seenUpTo ?? 0, messages.at(-1)?.id ?? 0);
    if (seenUpTo === null) return;
    const fresh = messages.filter((m) => m.id > seenUpTo && m.author !== login && m.kind !== 'status');
    const unannounced = fresh.filter((m) => local.claim(`notified/${m.id}`));
    if (unannounced.length > 0) this.notify(unannounced);
    local.prune('notified');
  }
}
