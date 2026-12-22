import { FileStore } from '../adapters/file-store.ts';
import { detectProject, signInFromGit } from '../adapters/git.ts';
import { GitHubStore } from '../adapters/github-store.ts';
import { nodeCrypto } from '../adapters/node-crypto.ts';
import { Inbox } from '../app/inbox.ts';
import { Messenger } from '../app/messenger.ts';
import type { Project, Settings } from '../app/ports.ts';
import { join, Roster } from '../app/roster.ts';

const LOCAL_TEST_API = /^http:\/\/127\.0\.0\.1:\d+$/;

export const local = new FileStore();

function openStore(repository: string, timeoutMs?: number): GitHubStore {
  const testApi = process.env.TEAM_SYNC_TEST_API;
  const test = testApi && LOCAL_TEST_API.test(testApi) ? { api: testApi, signIn: async () => process.env.TEAM_SYNC_TEST_TOKEN ?? '' } : null;
  return new GitHubStore(repository, { signIn: signInFromGit, ...(timeoutMs && { timeoutMs }), ...test });
}

export const projectFolder = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();

export function joinTeam(repository: string, name: string): Promise<Settings> {
  return join({ store: openStore(repository), local, crypto: nodeCrypto }, repository, name);
}

export interface Team {
  settings: Settings;
  roster: Roster;
  /** Null when the folder is not a project shared through git. */
  channel: { project: Project; messenger: Messenger; inbox: Inbox } | null;
}

/** Connects the parts for one project folder, or returns null before setup. */
export async function openTeam(folder: string, timeoutMs?: number): Promise<Team | null> {
  const settings = local.read<Settings>('settings');
  if (!settings) return null;
  const context = { store: openStore(settings.repository, timeoutMs), local, crypto: nodeCrypto };
  const roster = new Roster(context, settings);
  const project = await detectProject(folder);
  if (!project) return { settings, roster, channel: null };
  const messenger = new Messenger({ ...context, roster, settings, project });
  return { settings, roster, channel: { project, messenger, inbox: new Inbox(messenger, local, settings.login, project) } };
}
