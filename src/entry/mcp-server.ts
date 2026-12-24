import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { showToast } from '../adapters/toast.ts';
import { Watcher } from '../app/watcher.ts';
import { keepUpdated } from '../app/updates.ts';
import { currentConversation, downloads, installer, local, openTeam } from './compose.ts';
import { announcement } from './present.ts';
import { registerTools } from './tools.ts';

const CHECK_EVERY_MS = Number(process.env.TEAM_SYNC_CHECK_MS) || 15_000;
const RETRY_AFTER_MS = Math.max(CHECK_EVERY_MS, 60_000);

/** Keeps checking for messages for as long as Claude Code is open. */
async function watch(): Promise<never> {
  let watcher: Watcher | null = null;
  let watched = '';
  for (;;) {
    let pause = CHECK_EVERY_MS;
    try {
      const team = await openTeam(currentConversation());
      const identity = team?.channel ? JSON.stringify([team.channel.settings, team.channel.project]) : '';
      if (team?.channel && watched !== identity) {
        const { messenger, inbox, project, settings } = team.channel;
        const { user, windowsNotifications } = settings;
        watched = identity;
        // One private channel per round keeps the whole team within Slack's limits.
        watcher = new Watcher({ messenger, inbox, local, user }, { olderThanMs: CHECK_EVERY_MS * 0.8, rooms: 1 }, (messages) => {
          const title = announcement(messages);
          if (title && windowsNotifications) showToast(title, `פרויקט ${project.name} · פתחי את קלוד קוד כדי לקרוא`);
        });
      }
      if (identity) await watcher?.check();
    } catch {
      pause = RETRY_AFTER_MS;
    }
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}

serveStdio(() => {
  const server = new McpServer({ name: 'team-sync', version: '1.2.0' });
  registerTools(server);
  return server;
});
process.stdin.on('close', () => process.exit(0));
downloads.prune();
void watch();
// Without a network the next conversation tries again.
void keepUpdated(local, () => installer.update()).catch(() => {});
