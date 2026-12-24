import type { LocalStore, Settings } from './ports.ts';

const FOLDER = 'workspaces';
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
    const all = this.local.names(FOLDER).map((name) => this.local.read<Settings>(name)).filter((s) => s !== null);
    return all.sort((a, b) => a.joinedAt - b.joinedAt);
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

  /** Moves the records of a version that knew a single workspace. */
  private adoptOnlyOne(): void {
    const only = this.local.read<Omit<Settings, 'clientId' | 'joinedAt'>>('settings');
    if (!only) return;
    const connection = this.local.read('connection');
    if (connection && !this.local.read(connectionName(only.workspace))) this.local.write(connectionName(only.workspace), connection);
    this.save({ ...only, clientId: this.firstClientId, joinedAt: 0 });
    this.local.remove('settings');
    this.local.remove('connection');
  }
}
