import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { ClaudeInstaller, type Run } from '../../src/panel/installer.ts';
import { knownProjects } from '../../src/panel/projects.ts';
import { temporaryFolder } from '../support/team.ts';

let source = '';
let home = '';
let calls: string[] = [];
let installed: object[] = [];
let isRefusing = false;

const run: Run = async (program, args) => {
  if (program === 'broken') return { isDone: false, output: '' };
  calls.push(args.join(' '));
  if (args[1] === 'list') return { isDone: true, output: JSON.stringify(installed) };
  return { isDone: !isRefusing || args[0] === '--version', output: isRefusing ? 'no space left' : '' };
};
const installer = (programs = ['broken', 'claude']) => new ClaudeInstaller(source, home, () => programs, run);

beforeEach(() => {
  source = path.join(temporaryFolder(), 'הצוות שלי');
  home = path.join(temporaryFolder(), 'app');
  [calls, installed, isRefusing] = [[], [], false];
  const folder = path.join(source, 'plugins', 'team-sync', '.claude-plugin');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'plugin.json'), '{"version":"2.0.0"}');
});

describe('installing into Claude Code', () => {
  it('skips a broken program and installs from a lasting copy', async () => {
    expect(await installer().isInstalled()).toBe(false);
    await installer().install();
    expect(calls.at(-1)).toBe(`plugin install team-sync --marketplace ${home}`);
    expect(fs.existsSync(path.join(home, 'plugins', 'team-sync', '.claude-plugin', 'plugin.json'))).toBe(true);
  });
  it('updates an older version and recognizes the current one', async () => {
    installed = [{ id: 'team-sync@team-tools', version: '1.0.0' }];
    expect(await installer().isInstalled()).toBe(false);
    await installer().install();
    expect(calls.slice(-2)).toEqual(['plugin marketplace update team-tools', 'plugin update team-sync@team-tools']);
    installed = [{ id: 'team-sync@team-tools', version: '2.0.0' }];
    expect(await installer().isInstalled()).toBe(true);
  });
  it('does not erase itself when it runs from the lasting copy', async () => {
    home = source;
    await installer().install();
    expect(fs.existsSync(path.join(source, 'plugins'))).toBe(true);
  });
  it('explains a missing program and a failed installation', async () => {
    await expect(installer(['broken']).isInstalled()).rejects.toThrow('CLAUDE_MISSING');
    isRefusing = true;
    await expect(installer().install()).rejects.toThrow('no space left');
  });
});

describe('removing from Claude Code', () => {
  it('removes the plugin and then the place it came from', async () => {
    installed = [{ id: 'team-sync@team-tools', version: '2.0.0' }];
    await installer().uninstall();
    expect(calls.slice(-2)).toEqual(['plugin uninstall team-sync@team-tools', 'plugin marketplace remove team-tools']);
  });
  it('skips a plugin that is already gone', async () => {
    await installer().uninstall();
    expect(calls).not.toContain('plugin uninstall team-sync@team-tools');
  });
});

describe('projects known to Claude Code', () => {
  it('lists shared projects once and skips missing and private folders', async () => {
    const [a, b, plain] = [temporaryFolder(), temporaryFolder(), temporaryFolder()];
    for (const folder of [a, b]) {
      execFileSync('git', ['init', '-q', folder]);
      execFileSync('git', ['-C', folder, 'remote', 'add', 'origin', 'https://github.com/team/app.git']);
    }
    const record = path.join(plain, 'claude.json');
    fs.writeFileSync(record, JSON.stringify({ projects: { [a]: {}, [b]: {}, [plain]: {}, 'C:/none': {} } }));
    expect(await knownProjects(record)).toEqual([{ id: 'github.com/team/app', name: 'app' }]);
    expect(await knownProjects(path.join(plain, 'none.json'))).toEqual([]);
  });
});
