import { spawn } from 'node:child_process';
import path from 'node:path';

/** Shows a Windows notification. Does nothing on other systems. */
export function showToast(title: string, body: string): void {
  if (process.platform !== 'win32') return;
  const powershell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = path.join(import.meta.dirname, '..', 'scripts', 'toast.ps1');
  const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
    env: { ...process.env, TEAM_SYNC_TOAST_TITLE: title, TEAM_SYNC_TOAST_BODY: body },
    stdio: 'ignore',
    windowsHide: true,
  });
  child.on('error', () => {});
  child.unref();
}
