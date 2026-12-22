import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileStore } from '../../src/adapters/file-store.ts';
import { GitHubStore } from '../../src/adapters/github-store.ts';
import { nodeCrypto } from '../../src/adapters/node-crypto.ts';
import { Inbox } from '../../src/app/inbox.ts';
import { Messenger } from '../../src/app/messenger.ts';
import { join, Roster } from '../../src/app/roster.ts';
import { FakeGitHub } from './fake-github.ts';

export const project = { id: 'github.com/team/app', name: 'app' };
export const temporaryFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'team-sync-'));

export async function computerOf(api: string, login: string, name: string, on = project) {
  const local = new FileStore(temporaryFolder());
  const store = new GitHubStore('team/messages', { api, signIn: async () => login });
  const context = { store, local, crypto: nodeCrypto };
  const settings = await join(context, 'team/messages', name);
  const roster = new Roster(context, settings);
  const messenger = new Messenger({ ...context, roster, settings, project: on });
  return { local, store, settings, roster, messenger, inbox: new Inbox(messenger, local, settings.login, on) };
}
export type Computer = Awaited<ReturnType<typeof computerOf>>;

/** Lea owns the repository and leads. Rachel and Sara are members. */
export async function startTeam(ownerType: FakeGitHub['ownerType'] = 'User') {
  const github = new FakeGitHub();
  github.ownerType = ownerType;
  github.collaborators = new Set(['Rachel', 'Sara']);
  const api = await github.start();
  const lea = await computerOf(api, 'Lea', 'לאה');
  const rachel = await computerOf(api, 'Rachel', 'רחל');
  const sara = await computerOf(api, 'Sara', 'שרה');
  for (const c of [lea, rachel, sara]) await c.roster.refresh();
  return { github, api, lea, rachel, sara };
}

export async function received(computer: Computer) {
  await computer.messenger.sync();
  return computer.messenger.messages();
}
