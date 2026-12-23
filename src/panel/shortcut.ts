import { spawn } from 'node:child_process';
import path from 'node:path';

const NAME = 'הצוות שלי.lnk';

/** Puts a shortcut to the team's window on the desktop. Joining goes on without it when Windows refuses. */
export function createShortcut(program: string, folder = ''): Promise<void> {
  const powershell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = [
    '$shell = New-Object -ComObject WScript.Shell',
    "$folder = if ($env:TEAM_SYNC_FOLDER) { $env:TEAM_SYNC_FOLDER } else { [Environment]::GetFolderPath('Desktop') }",
    '$link = $shell.CreateShortcut((Join-Path $folder $env:TEAM_SYNC_LINK))',
    '$link.TargetPath = $env:TEAM_SYNC_NODE',
    '$link.Arguments = [char]34 + $env:TEAM_SYNC_PROGRAM + [char]34',
    '$link.WindowStyle = 7',
    '$link.Save()',
  ].join('; ');
  const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { ...process.env, TEAM_SYNC_LINK: NAME, TEAM_SYNC_FOLDER: folder, TEAM_SYNC_NODE: process.execPath, TEAM_SYNC_PROGRAM: program },
    stdio: 'ignore',
    windowsHide: true,
  });
  return new Promise((resolve) => {
    child.on('error', () => resolve());
    child.on('close', () => resolve());
  });
}
