import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { UserError } from '../core/errors.ts';

const PLUGIN = 'team-sync@team-tools';
const installedList = z.array(z.looseObject({ id: z.string(), version: z.string().optional() }));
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

/** Places where the Claude app and the command line version keep their program. */
function claudePrograms(): string[] {
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');
  const roaming = process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming');
  const find = (folder: string, pattern: string) => fs.globSync(pattern, { cwd: folder }).map((f) => path.join(folder, f));
  return [
    ...newestFirst([
      ...find(local, 'Claude-Data/*/claude-code/**/claude.exe'),
      ...find(local, 'Packages/Claude_*/LocalCache/Roaming/Claude/claude-code/**/claude.exe'),
      ...find(roaming, 'Claude/claude-code/**/claude.exe'),
    ]),
    ...find(os.homedir(), '.local/bin/claude.exe'),
  ];
}

export class ClaudeInstaller implements Installer {
  private readonly source: string;
  private readonly home: string;
  private readonly programs: () => string[];
  private readonly run: Run;
  private program: Promise<string> | null = null;

  /** The source is the folder that holds the marketplace. A lasting copy of it is kept at home. */
  constructor(source: string, home: string, programs = claudePrograms, run = runProgram) {
    this.source = source;
    this.home = home;
    this.programs = programs;
    this.run = run;
  }

  async isInstalled(): Promise<boolean> {
    const version = (await this.installed())?.version;
    return version === this.versionIn(this.source);
  }

  async install(): Promise<void> {
    if (path.resolve(this.source) !== path.resolve(this.home)) {
      fs.rmSync(this.home, { recursive: true, force: true });
      // The synchronous copy of Node 22 crashes on folder names that are not in English.
      await fs.promises.cp(this.source, this.home, { recursive: true });
    }
    const isUpdate = (await this.installed()) !== null;
    if (isUpdate) {
      await this.claude(['plugin', 'marketplace', 'update', 'team-tools']);
      await this.claude(['plugin', 'update', PLUGIN]);
    } else {
      await this.claude(['plugin', 'install', 'team-sync', '--marketplace', this.home]);
    }
  }

  async uninstall(): Promise<void> {
    if (await this.installed()) await this.claude(['plugin', 'uninstall', PLUGIN]);
    await this.claude(['plugin', 'marketplace', 'remove', 'team-tools']);
  }

  private async installed() {
    const list = installedList.safeParse(JSON.parse(await this.claude(['plugin', 'list', '--json'])));
    return list.data?.find((p) => p.id === PLUGIN) ?? null;
  }

  private versionIn(folder: string): string {
    const file = path.join(folder, 'plugins', 'team-sync', '.claude-plugin', 'plugin.json');
    return manifest.parse(JSON.parse(fs.readFileSync(file, 'utf8'))).version;
  }

  private async claude(args: string[]): Promise<string> {
    this.program ??= this.findProgram();
    const { isDone, output } = await this.run(await this.program, args);
    if (!isDone) throw new UserError(`Claude Code could not change the plugin. ${output.slice(-300)}`);
    return output;
  }

  private async findProgram(): Promise<string> {
    for (const program of this.programs()) if ((await this.run(program, ['--version'])).isDone) return program;
    this.program = null;
    throw new UserError('CLAUDE_MISSING');
  }
}
