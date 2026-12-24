import { spawn } from 'node:child_process';
import path from 'node:path';
import { invitationPath, readInvitation } from '../adapters/invitation.ts';
import { RETURN_PORT } from '../adapters/slack-app.ts';
import { openWindowsBrowser } from '../adapters/slack-sign-in.ts';
import { knownConversations } from '../panel/conversations.ts';
import { Panel } from '../panel/server.ts';
import { downloads, installer, leaveSlack, links, local, openChat, openProject, remember, site, testBrowser, workspaces } from './compose.ts';

const IDLE_MS = 20 * 60_000;
const RECORD = 'panel';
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
  await Promise.all([installer.uninstall().catch(() => {}), ...workspaces.list().map(leaveSlack)]);
  try {
    downloads.clear();
  } catch {
    // A file that is open in another program stays.
  }
  local.clear();
}

/** Serves the window until nobody has used it for a while. It opens at the given page. */
async function serve(page: string): Promise<void> {
  const panel = new Panel({
    site,
    conversations: () => knownConversations(),
    links,
    workspaces: () => workspaces.list(),
    remember,
    leave: leaveSlack,
    chat: (settings) => openChat(settings),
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
    if (open) openBrowser(open.address + page);
    return;
  }
  local.write(RECORD, { address });
  openBrowser(address + page);
  setInterval(() => {
    if (Date.now() - panel.lastUsed >= IDLE_MS) stop();
  }, 60_000);
}

/** The shortcut leads to the version that was installed first, and updates arrive beside it. */
async function open(page = ''): Promise<void> {
  const newest = path.join(await installer.newestPlugin(), 'dist', 'panel.mjs');
  spawn(process.execPath, [newest, '--serve', page], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

const [action, detail = ''] = process.argv.slice(2);
switch (action) {
  case '--serve':
    await serve(detail);
    break;
  // What follows comes from a web page, so it is only ever read as an invitation.
  case '--invitation': {
    const invitation = readInvitation(detail);
    await open(invitation ? invitationPath(invitation) : '');
    break;
  }
  case '--uninstall':
    await uninstall();
    break;
  case '--restart':
    await stopOpenWindow();
    await open();
    break;
  default:
    await open();
}
