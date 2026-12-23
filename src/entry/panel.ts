import { spawn } from 'node:child_process';
import path from 'node:path';
import { RETURN_PORT } from '../adapters/slack-app.ts';
import { openWindowsBrowser } from '../adapters/slack-sign-in.ts';
import { defaultFolder } from '../adapters/file-store.ts';
import { ClaudeInstaller } from '../panel/installer.ts';
import { knownProjects } from '../panel/projects.ts';
import { Panel } from '../panel/server.ts';
import { createShortcut } from '../panel/shortcut.ts';
import { leaveSlack, local, openChat, openProject, readSettings, remember, site } from './compose.ts';

const IDLE_MS = 20 * 60_000;
const RECORD = 'panel';
const home = path.join(defaultFolder(), 'app');

/** Serves the window until nobody has used it for a while. */
async function serve(): Promise<void> {
  const installer = new ClaudeInstaller(path.resolve(import.meta.dirname, '..', '..', '..'), home);
  const panel = new Panel({
    site,
    projects: () => knownProjects(),
    settings: readSettings,
    remember,
    leave: leaveSlack,
    chat: openChat,
    roster: (settings, project) => openProject(settings, project).roster,
    installer: {
      isInstalled: () => installer.isInstalled(),
      install: async () => {
        await installer.install();
        await createShortcut(path.join(home, 'plugins', 'team-sync', 'dist', 'panel.mjs'));
      },
    },
  });
  let address: string;
  try {
    address = await panel.listen(RETURN_PORT);
  } catch {
    // The window is already open in another tab.
    const open = local.read<{ address: string }>(RECORD);
    if (open) openWindowsBrowser(open.address);
    return;
  }
  local.write(RECORD, { address });
  openWindowsBrowser(address);
  setInterval(() => {
    if (Date.now() - panel.lastUsed < IDLE_MS) return;
    local.remove(RECORD);
    process.exit(0);
  }, 60_000);
}

if (process.argv.includes('--serve')) await serve();
else spawn(process.execPath, [import.meta.filename, '--serve'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
