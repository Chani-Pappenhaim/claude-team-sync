import type { LocalStore, Project } from './ports.ts';
import type { Messenger, TeamMessage } from './messenger.ts';

const FIRST_TIME_MESSAGES = 10;
const RECENT_STATUS_MS = 7 * 24 * 60 * 60_000;
const NOTICES_SHOWN = 3;

interface Cursor {
  lastId: number;
}

export interface Overview {
  statuses: TeamMessage[];
  notices: TeamMessage[];
}

/** Remembers what each conversation has already been shown. */
export class Inbox {
  private readonly messenger: Messenger;
  private readonly local: LocalStore;
  private readonly login: string;
  private readonly folder: string;

  constructor(messenger: Messenger, local: LocalStore, login: string, project: Project) {
    this.messenger = messenger;
    this.local = local;
    this.login = login;
    this.folder = `cursors/${encodeURIComponent(project.id)}`;
  }

  /** Returns teammates' messages this conversation has not been shown yet, and marks them as shown. */
  take(sessionId: string): TeamMessage[] {
    const messages = this.messenger.messages();
    const cursorName = `${this.folder}/${encodeURIComponent(sessionId)}`;
    const own = this.local.read<Cursor>(cursorName)?.lastId;
    const shownElsewhere = this.lastShown();
    const latest = messages.at(-1)?.id ?? 0;
    if (own === undefined || latest > own) this.local.write(cursorName, { lastId: Math.max(latest, own ?? shownElsewhere ?? 0) });
    this.local.prune(this.folder);
    const fromOthers = messages.filter((m) => m.author !== this.login);
    const start = own ?? shownElsewhere;
    return start === null ? fromOthers.slice(-FIRST_TIME_MESSAGES) : fromOthers.filter((m) => m.id > start);
  }

  /** The newest message shown in any conversation of this project, or null when none was. */
  lastShown(): number | null {
    const ids = this.local.names(this.folder).map((name) => this.local.read<Cursor>(name)?.lastId ?? 0);
    return ids.length > 0 ? Math.max(...ids) : null;
  }

  overview(): Overview {
    const messages = this.messenger.messages();
    const latestStatus = new Map(messages.filter((m) => m.kind === 'status' && m.isAuthentic).map((m) => [m.author, m]));
    const oldest = Date.now() - RECENT_STATUS_MS;
    return {
      statuses: [...latestStatus.values()].filter((m) => m.text && Date.parse(m.sentAt) > oldest),
      notices: messages.filter((m) => m.kind === 'notice' && m.isAuthentic).slice(-NOTICES_SHOWN),
    };
  }
}
