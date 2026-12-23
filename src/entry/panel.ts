import { spawn } from 'node:child_process';
import path from 'node:path';
import { RETURN_PORT } from '../adapters/slack-app.ts';
import { openWindowsBrowser } from '../adapters/slack-sign-in.ts';
import { defaultFolder } from '../adapters/file-store.ts';
import { ClaudeInstaller } from '../panel/installer.ts';
import { knownConversations } from '../panel/conversations.ts';
import { Panel } from '../panel/server.ts';
import { leaveSlack, linksOf, local, openChat, openProject, readSettings, remember, site, testBrowser } from './compose.ts';

const IDLE_MS = 20 * 60_000;
const RECORD = 'panel';
const installer = new ClaudeInstaller(path.resolve(import.meta.dirname, '..', '..', '..'), path.join(defaultFolder(), 'app'));
const openBrowser = testBrowser ? () => {} : openWindowsBrowser;

function stop(): never {
  local.remove(RECORD);
  process.exit(0);
}

/** Ends a window that is still open, for example one of an older version. */
async function stopOpenWindow(): Promise<void> {
  const open = local.read<{ address: string }>(RECORD);
  if (!open) return;
  await fetch(new URL('stop', open.address), { method: 'POST', signal: AbortSignal.timeout(5000) }).catch(() => {});
  local.remove(RECORD);
}

/** Leaves nothing behind. Every step runs even when an earlier one is impossible. */
async function uninstall(): Promise<void> {
  await stopOpenWindow();
  await Promise.all([installer.uninstall().catch(() => {}), readSettings() && leaveSlack()]);
  local.clear();
}

/** Serves the window until nobody has used it for a while. */
async function serve(): Promise<void> {
  const panel = new Panel({
    site,
    conversations: () => knownConversations(),
    links: linksOf,
    settings: readSettings,
    remember,
    leave: leaveSlack,
    chat: openChat,
    roster: (settings, project) => openProject(settings, project).roster,
    installer,
    stop,
  });
  let address: string;
  try {
    address = await panel.listen(testBrowser ? testBrowser.port : RETURN_PORT);
  } catch {
    // The window is already open in another tab.
    const open = local.read<{ address: string }>(RECORD);
    if (open) openBrowser(open.address);
    return;
  }
  local.write(RECORD, { address });
  openBrowser(address);
  setInterval(() => {
    if (Date.now() - panel.lastUsed >= IDLE_MS) stop();
  }, 60_000);
}

if (process.argv.includes('--serve')) await serve();
else if (process.argv.includes('--uninstall')) await uninstall();
else {
  if (process.argv.includes('--restart')) await stopOpenWindow();
  spawn(process.execPath, [import.meta.filename, '--serve'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}
