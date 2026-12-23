import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { LocalStore } from '../app/ports.ts';
import { UserError } from '../core/errors.ts';

const KEEP_MS = 30 * 24 * 60 * 60_000;
const RENAME_ATTEMPTS = 20;
const ABANDONED_MS = 30_000;
const WAIT_MS = 45_000;

export const defaultFolder = () => process.env.TEAM_SYNC_HOME || path.join(os.homedir(), '.claude-team-sync');

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Keeps private data as files in the user's home folder. */
export class FileStore implements LocalStore {
  private readonly folder: string;

  constructor(folder = defaultFolder()) {
    this.folder = folder;
  }

  read<T>(name: string): T | null {
    let text: string;
    try {
      text = fs.readFileSync(this.file(name), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    return JSON.parse(text) as T;
  }

  /** Replaces the file in one step, so that other programs never read half of it. */
  write(name: string, value: unknown): void {
    const target = this.prepare(name);
    const temporary = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(value), { mode: 0o600 });
    for (let attempt = 1; ; attempt++) {
      try {
        return fs.renameSync(temporary, target);
      } catch (error) {
        if (attempt === RENAME_ATTEMPTS) {
          fs.rmSync(temporary, { force: true });
          throw error;
        }
        pause(10);
      }
    }
  }

  remove(name: string): void {
    fs.rmSync(this.file(name), { force: true });
  }

  /** Removes everything that was saved, and leaves files of other programs alone. */
  clear(): void {
    const isOurs = /\.(json|tmp)$/;
    for (const { name } of this.entries().filter((e) => e.name !== 'app')) {
      const target = path.join(this.folder, name);
      if (isOurs.test(name)) fs.rmSync(target, { force: true });
      else if (fs.statSync(target).isDirectory()) new FileStore(target).clear();
    }
    if (this.entries().length === 0) fs.rmSync(this.folder, { recursive: true, force: true });
  }

  names(folder: string): string[] {
    try {
      return fs.readdirSync(path.join(this.folder, folder)).filter((f) => f.endsWith('.json')).map((f) => `${folder}/${f.slice(0, -5)}`);
    } catch {
      return [];
    }
  }

  claim(name: string): boolean {
    try {
      fs.closeSync(fs.openSync(this.prepare(name), 'wx'));
      return true;
    } catch (error) {
      // Windows reports a file that is just being removed as not permitted.
      if (['EEXIST', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) return false;
      throw error;
    }
  }

  async exclusive<T>(name: string, work: () => Promise<T>): Promise<T> {
    const giveUpAt = Date.now() + WAIT_MS;
    while (!this.claim(name)) {
      if (this.age(name) > ABANDONED_MS) this.remove(name);
      else if (Date.now() > giveUpAt) throw new UserError('Another program on this computer is still busy with team sync. Try again in a minute.');
      else await sleep(50);
    }
    try {
      return await work();
    } finally {
      this.remove(name);
    }
  }

  prune(folder: string): void {
    for (const name of this.names(folder)) if (this.age(name) > KEEP_MS) this.remove(name);
  }

  private entries(): fs.Dirent[] {
    return fs.existsSync(this.folder) ? fs.readdirSync(this.folder, { withFileTypes: true }) : [];
  }

  private age(name: string): number {
    return Date.now() - (fs.statSync(this.file(name), { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
  }

  private file(name: string): string {
    return path.join(this.folder, `${name}.json`);
  }

  private prepare(name: string): string {
    const target = this.file(name);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    return target;
  }
}
