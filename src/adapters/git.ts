import { execFile } from 'node:child_process';
import type { Project } from '../app/ports.ts';
import { UserError } from '../core/errors.ts';

function git(args: string[], input = '', env: NodeJS.ProcessEnv = {}): Promise<string | null> {
  return new Promise((resolve) => {
    const child = execFile('git', args, { timeout: 10_000, windowsHide: true, env: { ...process.env, ...env } }, (error, output) =>
      resolve(error ? null : output),
    );
    child.stdin?.on('error', () => {});
    child.stdin?.end(input);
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

/** Uses the GitHub sign-in that git already has on this computer, without opening a sign-in window. */
export async function signInFromGit(): Promise<string> {
  const output = await git(['credential', 'fill'], 'protocol=https\nhost=github.com\n\n', { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' });
  const token = /^password=(.+)$/m.exec(output ?? '')?.[1]?.trim();
  if (!token) throw new UserError('Git on this computer is not signed in to GitHub. Sign in once, for example by running "git push" in any GitHub project, and try again.');
  return token;
}
