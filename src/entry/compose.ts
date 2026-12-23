import path from 'node:path';
import { ClaudeInstaller, REPOSITORY } from '../adapters/claude-installer.ts';
import { claudeProjectOf } from '../adapters/claude-records.ts';
import { defaultFolder, FileStore } from '../adapters/file-store.ts';
import { SCOPES } from '../adapters/slack-app.ts';
import { SLACK } from '../adapters/slack-api.ts';
import { SlackChat } from '../adapters/slack-chat.ts';
import { SlackSession, type Connection } from '../adapters/slack-session.ts';
import { signInToSlack } from '../adapters/slack-sign-in.ts';
import { windowsVault } from '../adapters/windows-vault.ts';
import { Approvals } from '../app/approvals.ts';
import { Inbox } from '../app/inbox.ts';
import { ConversationLinks, type Conversation } from '../app/links.ts';
import { Messenger } from '../app/messenger.ts';
import type { Project, Settings } from '../app/ports.ts';
import { Roster } from '../app/roster.ts';
import { UserError } from '../core/errors.ts';

const LOCAL_TEST_SITE = /^http:\/\/127\.0\.0\.1:\d+$/;
const SETTINGS = 'settings';

export const local = new FileStore();

export const installer = new ClaudeInstaller({
  plugin: path.resolve(import.meta.dirname, '..'),
  copy: path.join(defaultFolder(), 'app'),
  repository: process.env.TEAM_SYNC_TEST_SITE ? null : REPOSITORY,
});

const testSite = LOCAL_TEST_SITE.test(process.env.TEAM_SYNC_TEST_SITE ?? '') ? process.env.TEAM_SYNC_TEST_SITE! : null;
export const site = testSite ?? SLACK;
const session = new SlackSession({ local, vault: windowsVault, site });

/** In tests, stands in for a person who presses the button on the join page and approves. */
async function approveInTest(address: string): Promise<void> {
  const page = await (await fetch(address)).text();
  const link = /class="button" href="([^"]+)"/.exec(page)![1]!.replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
  await fetch(`${link}&test_user=${process.env.TEAM_SYNC_TEST_USER}`);
}

export const testBrowser = testSite && { port: Number(process.env.TEAM_SYNC_TEST_PORT), openBrowser: (address: string) => void approveInTest(address) };

const folder = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();

interface Running {
  id: string;
  at: number;
}

/** Notes which conversation a running Claude Code shows, because clearing one starts another in the same program. */
export function noteConversation(id: string): void {
  local.write(`running/${process.ppid}`, { id, at: Date.now() } satisfies Running);
  local.prune('running');
}

/** The conversation that started this program. */
export function currentConversation(): Conversation {
  const startedAt = Date.now() - process.uptime() * 1000;
  const noted = local.read<Running>(`running/${process.ppid}`);
  return { id: noted && noted.at > startedAt ? noted.id : (process.env.CLAUDE_CODE_SESSION_ID ?? null), folder: folder() };
}

export const linksOf = ({ workspace }: Settings) => new ConversationLinks(local, workspace, claudeProjectOf);

export const openChat = (timeoutMs?: number) => new SlackChat({ session, local, site, ...(timeoutMs && { timeoutMs }) });

export const readSettings = () => local.read<Settings>(SETTINGS);

/** Saves an approved connection and learns who the person is. */
export async function remember(connection: Connection, windowsNotifications = false): Promise<Settings> {
  await session.save(connection);
  const chat = openChat();
  const { user, workspace, workspaceName } = await chat.whoAmI();
  const settings: Settings = {
    workspace, workspaceName, user, windowsNotifications,
    name: (await chat.person(user))?.name ?? user,
    permissions: { asked: SCOPES, given: connection.scopes },
  };
  local.write(SETTINGS, settings);
  return settings;
}

/** Opens the join page and remembers the connection once the person approves. */
export function joinTeam(windowsNotifications: boolean) {
  return signInToSlack({
    site,
    ...testBrowser,
    complete: async (connection) => {
      const { name, workspaceName } = await remember(connection, windowsNotifications);
      const team = (await openTeam(currentConversation()))!;
      const isInChannel = await (team.channel?.roster.refresh() ?? Promise.reject(new UserError(''))).then(() => true, () => false);
      return { name, workspaceName, projectName: team.channel?.project.name ?? null, isInChannel };
    },
  });
}

/** Ends the connection in Slack and removes it from this computer. */
export async function leaveSlack(): Promise<{ isEndedInSlack: boolean }> {
  const isEndedInSlack = await openChat().signOut().then(() => true, () => false);
  session.forget();
  local.remove(SETTINGS);
  return { isEndedInSlack };
}

export interface Team {
  settings: Settings;
  /** Null when the conversation is not connected to a shared project. */
  channel: ProjectTeam | null;
}

export interface ProjectTeam {
  project: Project;
  roster: Roster;
  messenger: Messenger;
  inbox: Inbox;
  approvals: Approvals;
}

export function openProject(settings: Settings, project: Project, timeoutMs?: number): ProjectTeam {
  const context = { chat: openChat(timeoutMs), local, settings, project };
  const roster = new Roster(context);
  const messenger = new Messenger({ ...context, roster });
  return {
    project, roster, messenger,
    inbox: new Inbox({ messenger, local, settings, project }),
    approvals: new Approvals({ local, project, roster, messenger }),
  };
}

/** Connects the parts for one conversation, or returns null before setup. */
export async function openTeam(conversation: Conversation, timeoutMs?: number): Promise<Team | null> {
  const settings = readSettings();
  if (!settings) return null;
  const project = linksOf(settings).projectOf(conversation);
  return { settings, channel: project && openProject(settings, project, timeoutMs) };
}
