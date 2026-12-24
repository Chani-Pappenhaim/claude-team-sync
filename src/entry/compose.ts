import path from 'node:path';
import { DownloadFolder } from '../adapters/attachments.ts';
import { ClaudeInstaller, REPOSITORY } from '../adapters/claude-installer.ts';
import { claudeProjectOf } from '../adapters/claude-records.ts';
import { defaultFolder, FileStore } from '../adapters/file-store.ts';
import { CLIENT_ID, SCOPES } from '../adapters/slack-app.ts';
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
import { Workspaces } from '../app/workspaces.ts';
import { UserError } from '../core/errors.ts';

const LOCAL_TEST_SITE = /^http:\/\/127\.0\.0\.1:\d+$/;

export const local = new FileStore();
export const downloads = new DownloadFolder(path.join(defaultFolder(), 'files'));
export const workspaces = new Workspaces(local, CLIENT_ID);
export const links = new ConversationLinks(local, claudeProjectOf);

export const installer = new ClaudeInstaller({
  plugin: path.resolve(import.meta.dirname, '..'),
  copy: path.join(defaultFolder(), 'app'),
  repository: process.env.TEAM_SYNC_TEST_SITE ? null : REPOSITORY,
});

const testSite = LOCAL_TEST_SITE.test(process.env.TEAM_SYNC_TEST_SITE ?? '') ? process.env.TEAM_SYNC_TEST_SITE! : null;
export const site = testSite ?? SLACK;
const sessions = new Map<string, SlackSession>();

function sessionOf(workspace: string): SlackSession {
  const session = sessions.get(workspace) ?? new SlackSession({ local, vault: windowsVault, site, workspace });
  sessions.set(workspace, session);
  return session;
}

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

export const openChat = ({ workspace }: Settings, timeoutMs?: number) =>
  new SlackChat({ session: sessionOf(workspace), local, site, workspace, ...(timeoutMs && { timeoutMs }) });

/** Saves an approved connection and learns which workspace it is for and who the person is there. */
export async function remember(connection: Connection, windowsNotifications = false): Promise<Settings> {
  const chat = new SlackChat({ session: { token: async () => connection.accessToken }, local, site, workspace: 'joining' });
  const { user, workspace, workspaceName } = await chat.whoAmI();
  const settings: Settings = {
    workspace, workspaceName, user, windowsNotifications,
    clientId: connection.clientId,
    joinedAt: workspaces.find(workspace)?.joinedAt ?? Date.now(),
    name: (await chat.person(user))?.name ?? user,
    permissions: { asked: SCOPES, given: connection.scopes },
  };
  await sessionOf(workspace).save(connection);
  workspaces.save(settings);
  return settings;
}

/** Opens the join page of the first workspace and remembers the connection once the person approves. */
export function joinTeam(windowsNotifications: boolean) {
  return signInToSlack({
    site,
    clientId: CLIENT_ID,
    ...testBrowser,
    complete: async (connection) => {
      const { name, workspaceName } = await remember(connection, windowsNotifications);
      const team = (await openTeam(currentConversation()))!;
      const isInChannel = await (team.channel?.roster.refresh() ?? Promise.reject(new UserError(''))).then(() => true, () => false);
      return { name, workspaceName, projectName: team.channel?.project.name ?? null, isInChannel };
    },
  });
}

/** Ends the connection to one workspace in Slack and removes it from this computer. */
export async function leaveSlack(settings: Settings): Promise<{ workspace: string; isEndedInSlack: boolean }> {
  const isEndedInSlack = await openChat(settings).signOut().then(() => true, () => false);
  sessionOf(settings.workspace).forget();
  workspaces.remove(settings.workspace);
  return { workspace: settings.workspaceName, isEndedInSlack };
}

export interface Team {
  /** Every workspace this computer is connected to. */
  workspaces: Settings[];
  /** Null when the conversation is not connected to a shared project. */
  channel: ProjectTeam | null;
}

export interface ProjectTeam {
  settings: Settings;
  chat: SlackChat;
  project: Project;
  roster: Roster;
  messenger: Messenger;
  inbox: Inbox;
  approvals: Approvals;
}

export function openProject(settings: Settings, project: Project, timeoutMs?: number): ProjectTeam {
  const context = { chat: openChat(settings, timeoutMs), local, settings, project };
  const roster = new Roster(context);
  const messenger = new Messenger({ ...context, roster });
  return {
    settings, chat: context.chat, project, roster, messenger,
    inbox: new Inbox({ messenger, local, settings, project }),
    approvals: new Approvals({ local, project, roster, messenger }),
  };
}

/** Connects the parts for one conversation, or returns null before setup. */
export async function openTeam(conversation: Conversation, timeoutMs?: number): Promise<Team | null> {
  const all = workspaces.list();
  if (all.length === 0) return null;
  const project = links.projectOf(conversation);
  const settings = all.find((s) => s.workspace === project?.workspace);
  return { workspaces: all, channel: project && settings ? openProject(settings, project, timeoutMs) : null };
}
