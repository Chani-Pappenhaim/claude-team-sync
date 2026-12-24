import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClaudeInstaller, claudePrograms, type InstallerParts, type Run } from '../../src/adapters/claude-installer.ts';
import { FileStore } from '../../src/adapters/file-store.ts';
import { keepUpdated } from '../../src/app/updates.ts';
import { temporaryFolder } from '../support/team.ts';

const PLUGIN = 'team-sync@team-tools';
let plugin = '';
let calls: string[] = [];
/** What Claude Code knows, and what each source offers. */
let source: string | null = null;
let installed: string | null = null;
let installPath = '';
let offered: Record<string, string> = {};
let hasGit = true;
let isRefusing = false;

const run: Run = async (program, args) => {
  const done = (output = '') => ({ isDone: true, output });
  if (program === 'broken') return { isDone: false, output: '' };
  if (program === 'git') return { isDone: hasGit, output: '' };
  const command = args.join(' ');
  if (command === '--version') return done();
  if (command === 'plugin list --json') return done(JSON.stringify(installed ? [{ id: PLUGIN, version: installed, installPath }] : []));
  if (command === 'plugin marketplace list --json') return done(JSON.stringify(source ? [{ name: 'team-tools', [source.includes(':') ? 'path' : 'repo']: source }] : []));
  calls.push(command);
  if (isRefusing) return { isDone: false, output: 'no space left' };
  if (args[2] === 'add') {
    if (!offered[args[3]!]) return { isDone: false, output: 'not reachable' };
    source = args[3]!;
  }
  if (args[2] === 'remove') [source, installed] = [null, null];
  if (args[1] === 'install' || args[1] === 'update') installed = offered[source!]!;
  return done();
};
const installer = (more: Partial<InstallerParts> = {}) =>
  new ClaudeInstaller({ plugin, copy: 'C:/copy', repository: 'team/repo', programs: () => ['broken', 'claude'], run, ...more });

beforeEach(() => {
  plugin = temporaryFolder();
  fs.mkdirSync(path.join(plugin, '.claude-plugin'));
  fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), '{"version":"2.10.0"}');
  [calls, source, installed, installPath, hasGit, isRefusing] = [[], null, null, '', true, false];
  offered = { 'team/repo': '2.10.0', 'C:/copy': '2.10.0' };
});

describe('installing into Claude Code', () => {
  it('uses the shared repository, so that updates arrive', async () => {
    expect(await installer().isInstalled()).toBe(false);
    await installer().install();
    expect(calls).toEqual(['plugin marketplace add team/repo', `plugin install ${PLUGIN}`]);
    expect(await installer().isInstalled()).toBe(true);
  });
  it('moves an earlier installation from a folder to the repository', async () => {
    [source, installed] = ['C:/copy', '2.9.0'];
    await installer().install();
    expect(calls).toEqual(['plugin marketplace remove team-tools', 'plugin marketplace add team/repo', `plugin install ${PLUGIN}`]);
  });
  it.each([
    ['there is no Git', () => void (hasGit = false)],
    ['the repository cannot be reached', () => void delete offered['team/repo']],
    ['the repository is older than the installer', () => void (offered['team/repo'] = '2.9.0')],
  ])('uses the copy when %s', async (_, given) => {
    given();
    await installer().install();
    expect([source, installed]).toEqual(['C:/copy', '2.10.0']);
  });
  it('updates the copy when it is in use already', async () => {
    [source, installed] = ['C:/copy', '2.9.0'];
    await installer({ repository: null }).install();
    expect(calls).toEqual(['plugin marketplace update team-tools', `plugin update ${PLUGIN}`]);
  });
  it.each([['2.9.9', false], ['1.99.0', false], ['2.10.0', true], ['2.10.1', true], ['3.0.0', true], ['2.10.0+2', true]])('compares version %s', async (version, isEnough) => {
    installed = version;
    expect(await installer().isInstalled()).toBe(isEnough);
  });
  it('tells builds of the same version apart', async () => {
    fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), '{"version":"2.10.0+2"}');
    const isEnough = (version: string) => ((installed = version), installer().isInstalled());
    expect([await isEnough('2.10.0'), await isEnough('2.10.0+1'), await isEnough('2.10.0+2'), await isEnough('2.10.0+10'), await isEnough('2.10.1')]).toEqual([false, false, true, true, true]);
  });
  it.each([
    ['the app', 'local/Claude-Data/x/claude-code/1/y/claude.exe'], ['the extension for VS Code', 'home/.vscode/extensions/anthropic.claude-code-2.1.0-win32-x64/resources/native-binary/claude.exe'],
    ['the extension for Cursor', 'home/.cursor/extensions/anthropic.claude-code-2.1.0/resources/native-binary/claude.exe'], ['the terminal', 'home/.local/bin/claude.exe'],
    ['npm', 'roaming/npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe'], ['WinGet', 'local/Microsoft/WinGet/Packages/Anthropic.ClaudeCode_x/claude.exe'],
  ])('finds Claude Code of %s when it is the only one', (_, place) => {
    const root = temporaryFolder();
    vi.stubEnv('LOCALAPPDATA', path.join(root, 'local'));
    vi.stubEnv('APPDATA', path.join(root, 'roaming'));
    vi.stubEnv('USERPROFILE', path.join(root, 'home'));
    vi.stubEnv('CLAUDE_CODE_EXECPATH', '');
    for (const folder of ['local', 'roaming', 'home']) fs.mkdirSync(path.join(root, folder));
    expect(claudePrograms()).toEqual([]);
    const program = path.join(root, place);
    fs.mkdirSync(path.dirname(program), { recursive: true });
    fs.writeFileSync(program, '');
    expect(claudePrograms()).toEqual([program]);
    vi.unstubAllEnvs();
  });
  it('explains a missing program and a failed installation', async () => {
    await expect(installer({ programs: () => ['broken'] }).install()).rejects.toThrow('CLAUDE_MISSING');
    isRefusing = true;
    await expect(installer().install()).rejects.toThrow('no space left');
  });
});

describe('updating by itself', () => {
  it('brings the new version from the repository', async () => {
    [source, installed] = ['team/repo', '2.10.0'];
    offered['team/repo'] = '2.11.0';
    await installer().update();
    expect(installed).toBe('2.11.0');
  });
  it('leaves an installation from a folder alone', async () => {
    source = 'C:/copy';
    await installer().update();
    expect(calls).toEqual([]);
  });
  it('happens once in a while for all conversations together', async () => {
    const local = new FileStore(temporaryFolder());
    let count = 0;
    const update = async () => void (count += 1);
    await Promise.all([keepUpdated(local, update, {}), keepUpdated(local, update, {})]);
    expect(count).toBe(1);
    local.write('updated', { at: Date.now() - 7 * 60 * 60_000 });
    await keepUpdated(local, update, { DISABLE_AUTOUPDATER: '1' });
    expect(count).toBe(1);
    await keepUpdated(local, update, {});
    expect(count).toBe(2);
  });
  it.each([
    ['in the desktop app, which always sets this', { DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' }, 1],
    ['when the automatic updater is off', { DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_ENTRYPOINT: 'cli' }, 0],
    ['when all updates are off', { DISABLE_UPDATES: '1', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' }, 0],
    ['when extra traffic is off', { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' }, 0],
  ])('respects the settings %s', async (_, settings, expected) => {
    let count = 0;
    await keepUpdated(new FileStore(temporaryFolder()), async () => void (count += 1), settings);
    expect(count).toBe(expected);
  });
  it('opens the window of the newest version', async () => {
    [installed, installPath] = ['2.11.0', temporaryFolder()];
    expect(await installer().newestPlugin()).toBe(installPath);
    installed = '2.10.0';
    expect(await installer().newestPlugin()).toBe(plugin);
    [installed, installPath] = ['2.11.0', 'C:/gone'];
    expect(await installer().newestPlugin()).toBe(plugin);
    expect(await installer({ programs: () => [] }).newestPlugin()).toBe(plugin);
  });
});

describe('removing from Claude Code', () => {
  it('removes the plugin and then the place it came from', async () => {
    [source, installed] = ['team/repo', '2.10.0'];
    await installer().uninstall();
    expect(calls).toEqual([`plugin uninstall ${PLUGIN}`, 'plugin marketplace remove team-tools']);
  });
  it('skips a plugin that is already gone', async () => {
    await installer().uninstall();
    expect(calls).toEqual(['plugin marketplace remove team-tools']);
  });
});
