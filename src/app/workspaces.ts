import type { LocalStore, Settings } from './ports.ts';

const FOLDER = 'workspaces';
const MOVED = 'moved';
const nameOf = (workspace: string) => `${FOLDER}/${workspace}`;

/** Where the protected connection of one workspace is kept. */
export const connectionName = (workspace: string) => `connections/${workspace}`;

/** The Slack workspaces that this computer is connected to. */
export class Workspaces {
  private readonly local: LocalStore;
  private readonly firstClientId: string;

  /** The first client id belongs to the workspace that was saved when only one was possible. */
  constructor(local: LocalStore, firstClientId: string) {
    this.local = local;
    this.firstClientId = firstClientId;
  }

  list(): Settings[] {
    this.adoptOnlyOne();
    return this.saved().sort((a, b) => a.joinedAt - b.joinedAt);
  }

  find(workspace: string): Settings | null {
    return this.list().find((s) => s.workspace === workspace) ?? null;
  }

  save(settings: Settings): void {
    this.local.write(nameOf(settings.workspace), settings);
  }

  remove(workspace: string): void {
    this.local.remove(nameOf(workspace));
  }

  /** Tells once that the records moved, because conversations of the earlier version no longer find them. */
  takeMoved(): boolean {
    const isMoved = this.local.read(MOVED) !== null;
    if (isMoved) this.local.remove(MOVED);
    return isMoved;
  }

  /** Moves the records of a version that knew a single workspace. What that version saved is always the newest. */
  private adoptOnlyOne(): void {
    const only = this.local.read<Omit<Settings, 'clientId' | 'joinedAt'>>('settings');
    const connection = this.local.read('connection');
    if (!only && !connection) return;
    // The earlier version may finish renewing the connection after its settings moved.
    const workspace = only?.workspace ?? this.saved().find((s) => s.joinedAt === 0)?.workspace;
    if (!workspace) return;
    if (connection) this.local.write(connectionName(workspace), connection);
    if (only) {
      this.save({ ...only, clientId: this.firstClientId, joinedAt: 0 });
      this.local.write(MOVED, {});
    }
    this.local.remove('settings');
    this.local.remove('connection');
  }

  private saved(): Settings[] {
    return this.local.names(FOLDER).map((name) => this.local.read<Settings>(name)).filter((s) => s !== null);
  }
}
