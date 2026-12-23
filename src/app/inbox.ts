import type { Messenger, TeamMessage } from './messenger.ts';
import { scopeOf, type LocalStore, type Project, type Settings } from './ports.ts';

const FIRST_TIME_MESSAGES = 10;
const REMEMBERED = 2000;
const RECENT_STATUS_MS = 7 * 24 * 60 * 60_000;
const NOTICES_SHOWN = 3;

interface Shown {
  ids: string[];
}

export interface Overview {
  statuses: TeamMessage[];
  notices: TeamMessage[];
}

/** Remembers what each conversation has already been shown. */
export class Inbox {
  private readonly messenger: Messenger;
  private readonly local: LocalStore;
  private readonly user: string;
  private readonly folder: string;

  constructor({ messenger, local, settings, project }: { messenger: Messenger; local: LocalStore; settings: Settings; project: Project }) {
    this.messenger = messenger;
    this.local = local;
    this.user = settings.user;
    this.folder = `shown/${scopeOf(settings, project)}`;
  }

  /** Returns teammates' messages this conversation has not been shown yet, and marks them as shown. */
  take(sessionId: string): TeamMessage[] {
    const messages = this.messenger.messages();
    const name = `${this.folder}/${encodeURIComponent(sessionId)}`;
    const own = this.local.read<Shown>(name)?.ids;
    const before = own ? new Set(own) : this.shown();
    const fresh = messages.filter((m) => !before?.has(m.id));
    if (!own || fresh.length > 0) {
      this.local.write(name, { ids: [...(before ?? []), ...fresh.map((m) => m.id)].slice(-REMEMBERED) } satisfies Shown);
      this.local.prune(this.folder);
    }
    const fromOthers = fresh.filter((m) => m.author !== this.user);
    return before ? fromOthers : fromOthers.slice(-FIRST_TIME_MESSAGES);
  }

  /** Messages shown in any conversation of this project, or null when there was none. */
  shown(): Set<string> | null {
    const names = this.local.names(this.folder);
    return names.length > 0 ? new Set(names.flatMap((name) => this.local.read<Shown>(name)?.ids ?? [])) : null;
  }

  overview(): Overview {
    const messages = this.messenger.messages();
    const latestStatus = new Map(messages.filter((m) => m.kind === 'status').map((m) => [m.author, m]));
    const oldest = Date.now() - RECENT_STATUS_MS;
    return {
      statuses: [...latestStatus.values()].filter((m) => m.text && Date.parse(m.sentAt) > oldest),
      notices: messages.filter((m) => m.kind === 'notice').slice(-NOTICES_SHOWN),
    };
  }
}
