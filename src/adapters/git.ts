import { execFile } from 'node:child_process';
import type { Project } from '../app/ports.ts';

function git(args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('git', args, { timeout: 10_000, windowsHide: true }, (error, output) => resolve(error ? null : output));
  });
}

/** Gives every form of a remote address the same project id, without any credentials in it. */
export function projectIdOf(remote: string): string | null {
  const address = remote.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  const match = /^[a-z+]+:\/\/(?:[^@/]*@)?([^/:]+)(?::\d+)?\/+(.+)$/i.exec(address) ?? /^(?:[^@/\\]+@)?([^:/\\]{2,}):\/*(.+)$/.exec(address);
  return match ? `${match[1]}/${match[2]}`.toLowerCase() : null;
}

/** Recognizes the project of a folder by its shared remote, or returns null when it has none. */
export async function detectProject(folder: string): Promise<Project | null> {
  const id = projectIdOf((await git(['-C', folder, 'config', '--get', 'remote.origin.url'])) ?? '');
  return id ? { id, name: id.split('/').at(-1)! } : null;
}
