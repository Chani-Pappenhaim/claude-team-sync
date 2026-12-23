import { spawn } from 'node:child_process';
import path from 'node:path';
import type { Vault } from '../app/ports.ts';
import { UserError } from '../core/errors.ts';

function run(action: 'Protect' | 'Unprotect', input: string): Promise<string> {
  if (process.platform !== 'win32') throw new UserError('Team sync can keep the Slack connection safely on Windows only.');
  const powershell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$data = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())',
    `$result = [Security.Cryptography.ProtectedData]::${action}($data, $null, 'CurrentUser')`,
    '[Console]::Out.Write([Convert]::ToBase64String($result))',
  ].join('; ');
  return new Promise((resolve, reject) => {
    const fail = () => reject(new UserError('The saved Slack connection cannot be opened on this computer. Run the team-sync setup again.'));
    const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString('latin1')));
    child.on('error', fail);
    child.on('close', (code) => (code === 0 && output ? resolve(output.trim()) : fail()));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

/** Uses the protection that Windows ties to the signed-in user. */
export const windowsVault: Vault = {
  protect: async (text) => run('Protect', Buffer.from(text, 'utf8').toString('base64')),
  reveal: async (sealed) => Buffer.from(await run('Unprotect', sealed), 'base64').toString('utf8'),
};
