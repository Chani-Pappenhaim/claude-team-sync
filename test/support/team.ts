import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileStore } from '../../src/adapters/file-store.ts';
import { CLIENT_ID, SCOPES } from '../../src/adapters/slack-app.ts';
import { SlackChat } from '../../src/adapters/slack-chat.ts';
import { Inbox } from '../../src/app/inbox.ts';
import { Messenger } from '../../src/app/messenger.ts';
import type { Settings } from '../../src/app/ports.ts';
import { Roster } from '../../src/app/roster.ts';
import { FakeSlack } from './fake-slack.ts';

export const project = { id: 'a1'.repeat(12), name: 'app' };
export const placed = { ...project, workspace: 'T1' };
export const temporaryFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'team-sync-'));

/** One person's computer, for one project. */
export function computerOf(site: string, user: string, on = project, folder = temporaryFolder(), workspace = 'T1') {
  const local = new FileStore(folder);
  const chat = new SlackChat({ session: { token: async () => user }, local, site, workspace });
  const settings: Settings = { workspace, clientId: CLIENT_ID, joinedAt: 0, workspaceName: 'הצוות שלנו', user, name: user, windowsNotifications: false, permissions: { asked: SCOPES, given: SCOPES } };
  const context = { chat, local, settings, project: on };
  const roster = new Roster(context);
  const messenger = new Messenger({ ...context, roster });
  return { site, folder, user, local, chat, settings, roster, messenger, inbox: new Inbox({ messenger, local, settings, project: on }) };
}
export type Computer = ReturnType<typeof computerOf>;

/** Lea opened the project's channel and leads. Rachel and Sara are members, Noa is only in the workspace. */
export async function startTeam() {
  const slack = new FakeSlack();
  const site = await slack.start();
  const [lea, rachel, sara] = [computerOf(site, 'ULEA'), computerOf(site, 'URACHEL'), computerOf(site, 'USARA')];
  await lea.roster.open();
  await lea.roster.invite('רחל');
  await lea.roster.invite('sara');
  for (const c of [lea, rachel, sara]) await c.roster.refresh();
  return { slack, site, lea, rachel, sara };
}
export type StartedTeam = Awaited<ReturnType<typeof startTeam>>;

export async function received(computer: Computer) {
  await computer.messenger.sync();
  return computer.messenger.messages();
}
