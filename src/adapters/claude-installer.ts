import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { UserError } from '../core/errors.ts';

export const REPOSITORY = 'Chani-Pappenhaim/claude-team-sync';
const MARKETPLACE = 'team-tools';
const PLUGIN = `team-sync@${MARKETPLACE}`;
const installedList = z.array(z.looseObject({ id: z.string(), version: z.string().optional(), installPath: z.string().optional() }));
const marketplaceList = z.array(z.looseObject({ name: z.string(), repo: z.string().optional(), path: z.string().optional() }));
const manifest = z.object({ version: z.string() });

/** Puts the plugin into Claude Code on this computer. */
export interface Installer {
  isInstalled(): Promise<boolean>;
  install(): Promise<void>;
  uninstall(): Promise<void>;
}

export type Run = (program: string, args: string[]) => Promise<{ isDone: boolean; output: string }>;

const runProgram: Run = (program, args) =>
  new Promise((resolve) => {
    execFile(program, args, { timeout: 90_000, windowsHide: true }, (error, output, problems) =>
      resolve({ isDone: !error, output: error ? `${output}\n${problems}`.trim() : output }));
  });

const newestFirst = (files: string[]) =>
  files.map((file) => ({ file, time: fs.statSync(file).mtimeMs })).sort((a, b) => b.time - a.time).map(({ file }) => file);

/** Editors that take extensions from the same shop or a similar one. */
const EDITORS = '{.vscode,.vscode-insiders,.vscode-oss,.cursor,.windsurf,.antigravity}';

/** Places where the Claude app, the extensions for editors and the terminal version keep their program. */
export function claudePrograms(): string[] {
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');
  const roaming = process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming');
  const find = (folder: string, pattern: string) => fs.globSync(pattern, { cwd: folder }).map((f) => path.join(folder, f));
  return [
    ...(process.env.CLAUDE_CODE_EXECPATH ? [process.env.CLAUDE_CODE_EXECPATH] : []),
    ...newestFirst([
      ...find(local, 'Claude-Data/*/claude-code/**/claude.exe'),
      ...find(local, 'Packages/Claude_*/LocalCache/Roaming/Claude/claude-code/**/claude.exe'),
      ...find(roaming, 'Claude/claude-code/**/claude.exe'),
      ...find(os.homedir(), `${EDITORS}/extensions/anthropic.claude-code-*/resources/native-binary/claude.exe`),
      ...find(os.homedir(), '.local/bin/claude.exe'),
      ...find(roaming, 'npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe'),
      ...find(local, 'Microsoft/WinGet/Packages/Anthropic.ClaudeCode*/claude.exe'),
    ]),
  ];
}

/** Whether the first version is at least as new as the second one. */
function isAtLeast(version: string, wanted: string): boolean {
  // What follows a plus sign is the build of the same version.
  const [a, b] = [version, wanted].map((v) => v.split(/[.+]/).map(Number)) as [number[], number[]];
  const at = [0, 1, 2, 3].find((index) => (a[index] ?? 0) !== (b[index] ?? 0));
  return at === undefined || (a[at] ?? 0) > (b[at] ?? 0);
}

export interface InstallerParts {
  /** The plugin that is running now. */
  plugin: string;
  /** A copy of the marketplace that came with the installer, for computers that cannot use the shared one. */
  copy: string;
  /** The shared marketplace, from which updates come. */
  repository: string | null;
  programs?: () => string[];
  run?: Run;
}

export class ClaudeInstaller implements Installer {
  private readonly parts: Required<InstallerParts>;
  private program: Promise<string> | null = null;

  constructor(parts: InstallerParts) {
    this.parts = { programs: claudePrograms, run: runProgram, ...parts };
  }

  async isInstalled(): Promise<boolean> {
    const version = (await this.installed())?.version;
    return !!version && isAtLeast(version, this.ownVersion());
  }

  async install(): Promise<void> {
    const { copy, repository } = this.parts;
    if (repository && (await this.parts.run('git', ['--version'])).isDone) {
      try {
        await this.installFrom(repository);
        if (await this.isInstalled()) return;
      } catch (error) {
        if (error instanceof UserError && error.message === 'CLAUDE_MISSING') throw error;
      }
    }
    await this.installFrom(copy);
  }

  /** Brings a newer version from the shared marketplace. It starts working in new conversations. */
  async update(): Promise<void> {
    if (this.parts.repository === null || (await this.source()) !== this.parts.repository) return;
    await this.claude(['plugin', 'marketplace', 'update', MARKETPLACE]);
    await this.claude(['plugin', 'update', PLUGIN]);
  }

  async uninstall(): Promise<void> {
    if (await this.installed()) await this.claude(['plugin', 'uninstall', PLUGIN]);
    await this.claude(['plugin', 'marketplace', 'remove', MARKETPLACE]);
  }

  /** The folder of the newest version on this computer, which may be newer than the running one. */
  async newestPlugin(): Promise<string> {
    const found = await this.installed().catch(() => null);
    const isNewer = found?.version && found.installPath && !isAtLeast(this.ownVersion(), found.version) && fs.existsSync(found.installPath);
    return isNewer ? found.installPath! : this.parts.plugin;
  }

  private async installFrom(source: string): Promise<void> {
    const current = await this.source();
    if (current === source) await this.claude(['plugin', 'marketplace', 'update', MARKETPLACE]);
    else {
      if (current) await this.claude(['plugin', 'marketplace', 'remove', MARKETPLACE]);
      await this.claude(['plugin', 'marketplace', 'add', source]);
    }
    await this.claude(['plugin', (await this.installed()) ? 'update' : 'install', PLUGIN]);
  }

  /** Where Claude Code takes the plugin from: a repository, a folder, or null when it does not know it. */
  private async source(): Promise<string | null> {
    const list = marketplaceList.parse(JSON.parse(await this.claude(['plugin', 'marketplace', 'list', '--json'])));
    const found = list.find((m) => m.name === MARKETPLACE);
    return found ? (found.repo ?? found.path ?? 'unknown') : null;
  }

  private async installed() {
    const list = installedList.safeParse(JSON.parse(await this.claude(['plugin', 'list', '--json'])));
    return list.data?.find((p) => p.id === PLUGIN) ?? null;
  }

  private ownVersion(): string {
    return manifest.parse(JSON.parse(fs.readFileSync(path.join(this.parts.plugin, '.claude-plugin', 'plugin.json'), 'utf8'))).version;
  }

  private async claude(args: string[]): Promise<string> {
    this.program ??= this.findProgram();
    const { isDone, output } = await this.parts.run(await this.program, args);
    if (!isDone) throw new UserError(`Claude Code could not change the plugin. ${output.slice(-300)}`);
    return output;
  }

  private async findProgram(): Promise<string> {
    for (const program of this.parts.programs()) if ((await this.parts.run(program, ['--version'])).isDone) return program;
    this.program = null;
    throw new UserError('CLAUDE_MISSING');
  }
}
