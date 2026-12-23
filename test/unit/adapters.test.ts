import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import { projectIdOf } from '../../src/adapters/git.ts';
import { CLIENT_ID, RETURN_PATH, RETURN_PORT, SCOPES } from '../../src/adapters/slack-app.ts';
import { SlackChat } from '../../src/adapters/slack-chat.ts';
import { windowsVault } from '../../src/adapters/windows-vault.ts';
import { FakeSlack } from '../support/fake-slack.ts';
import { computerOf, temporaryFolder } from '../support/team.ts';

describe('project recognition', () => {
  it.each([
    'https://github.com/Team/App.git',
    'https://user:secret@github.com/team/app/',
    'git@github.com:team/app.git',
    'ssh://git@github.com:22/team/app',
  ])('gives %s the shared id', (remote) => expect(projectIdOf(remote)).toBe('github.com/team/app'));
  it.each(['', 'C:\\repos\\app', '../app', '/srv/app.git'])('has no id for %j', (remote) => expect(projectIdOf(remote)).toBeNull());
});

describe('the Slack app definition', () => {
  it('matches what the plugin asks for', () => {
    const { oauth_config: oauth } = JSON.parse(fs.readFileSync('slack/app-manifest.json', 'utf8'));
    expect(oauth.scopes).toEqual({ user: SCOPES });
    expect(oauth.redirect_urls).toEqual([`http://localhost:${RETURN_PORT}${RETURN_PATH}`]);
    expect(CLIENT_ID).toMatch(/^\d+\.\d+$/);
  });
});

describe.runIf(process.platform === 'win32')('Windows protection', () => {
  it('opens what it closed and refuses anything else', async () => {
    const sealed = await windowsVault.protect('סוד');
    expect(Buffer.from(sealed, 'base64').toString()).not.toContain('סוד');
    expect(await windowsVault.reveal(sealed)).toBe('סוד');
    await expect(windowsVault.reveal(Buffer.from('other').toString('base64'))).rejects.toThrow('setup again');
  });
});

describe('local files', () => {
  it('clears what was saved, and keeps the program and files of others', () => {
    const folder = path.join(temporaryFolder(), 'home');
    const store = new FileStore(folder);
    store.write('settings', 1);
    store.write('seen/a', 1);
    store.write('app/plugin', 1);
    fs.writeFileSync(path.join(folder, 'notes.txt'), 'x');
    store.clear();
    expect(fs.readdirSync(folder).sort()).toEqual(['app', 'notes.txt']);
    fs.rmSync(path.join(folder, 'notes.txt'));
    fs.rmSync(path.join(folder, 'app'), { recursive: true });
    store.clear();
    expect(fs.existsSync(folder)).toBe(false);
    expect(() => store.clear()).not.toThrow();
  });
  it('keeps, lists, claims and removes', () => {
    const store = new FileStore(temporaryFolder());
    expect(store.read('folder/x')).toBeNull();
    expect(store.names('folder')).toEqual([]);
    store.write('folder/x', { a: 1 });
    expect(store.read('folder/x')).toEqual({ a: 1 });
    expect(store.names('folder')).toEqual(['folder/x']);
    expect([store.claim('c/1'), store.claim('c/1')]).toEqual([true, false]);
    store.remove('folder/x');
    store.remove('folder/x');
    expect(store.read('folder/x')).toBeNull();
  });
  it('removes only files older than a month', () => {
    const folder = temporaryFolder();
    const store = new FileStore(folder);
    store.write('f/old', 1);
    store.write('f/new', 1);
    fs.utimesSync(path.join(folder, 'f', 'old.json'), 0, 0);
    store.prune('f');
    expect(store.names('f')).toEqual(['f/new']);
  });
  it('lets one at a time work, also after a failure or an abandoned lock', async () => {
    const folder = temporaryFolder();
    const store = new FileStore(folder);
    let active = 0;
    const work = async () => {
      expect(++active).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 20));
      active--;
    };
    await Promise.all([store.exclusive('lock', work), store.exclusive('lock', work), store.exclusive('lock', work)]);
    await expect(store.exclusive('lock', async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    store.claim('lock');
    fs.utimesSync(path.join(folder, 'lock.json'), 0, 0);
    await expect(store.exclusive('lock', async () => 'done')).resolves.toBe('done');
  });
});

describe('Slack', () => {
  let slack: FakeSlack;
  let site = '';
  beforeEach(async () => void (site = await (slack = new FakeSlack()).start()));
  afterEach(() => slack.stop().catch(() => {}));

  it('collects every page', async () => {
    slack.pageSize = 2;
    expect((await computerOf(site, 'ULEA').chat.people()).map((p) => p.name)).toEqual(['לאה', 'רחל', 'שרה', 'נועה']);
  });
  it('replaces a rejected token once and repeats the request', async () => {
    const asked: (string | undefined)[] = [];
    const token = async (rejected?: string) => (asked.push(rejected), rejected ? 'ULEA' : 'old');
    const chat = new SlackChat({ session: { token }, local: new FileStore(temporaryFolder()), site });
    expect(await chat.whoAmI()).toEqual({ user: 'ULEA', workspace: 'T1', workspaceName: 'הצוות שלנו' });
    expect(asked).toEqual([undefined, 'old']);
  });
  it('explains refusals, known and unknown, and a lost connection', async () => {
    const { chat } = computerOf(site, 'ULEA');
    await expect(computerOf(site, 'stranger').chat.whoAmI()).rejects.toThrow('setup again');
    slack.refuseNext.set('auth.test', 'missing_scope');
    await expect(chat.whoAmI()).rejects.toThrow('lacks a permission');
    slack.refuseNext.set('auth.test', 'odd_reason');
    await expect(chat.whoAmI()).rejects.toThrow('refused the request (odd_reason)');
    await slack.stop();
    await expect(chat.whoAmI()).rejects.toThrow('could not be reached');
  });
});
