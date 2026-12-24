import type { Inbox } from './inbox.ts';
import type { Messenger, SyncOptions, TeamMessage } from './messenger.ts';
import type { LocalStore } from './ports.ts';

export type Notify = (messages: TeamMessage[]) => void;

/** Checks for new messages and announces each one once per computer. */
export class Watcher {
  private readonly parts: { messenger: Messenger; inbox: Inbox; local: LocalStore; user: string };
  private readonly pace: SyncOptions;
  private readonly notify: Notify;
  private seen: Set<string> | null = null;

  constructor(parts: Watcher['parts'], pace: SyncOptions, notify: Notify) {
    this.parts = parts;
    this.pace = pace;
    this.notify = notify;
  }

  async check(): Promise<void> {
    const { messenger, inbox, local, user } = this.parts;
    const seen = this.seen ?? inbox.shown();
    await messenger.sync(this.pace);
    const messages = messenger.messages();
    this.seen = new Set(messages.map((m) => m.id));
    if (!seen) return;
    const fresh = messages.filter((m) => !seen.has(m.id) && m.author !== user && m.kind !== 'status' && !m.isForOthers);
    const unannounced = fresh.filter((m) => local.claim(`notified/${m.id}`));
    if (unannounced.length > 0) this.notify(unannounced);
    local.prune('notified');
  }
}
