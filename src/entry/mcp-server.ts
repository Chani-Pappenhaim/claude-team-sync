import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { showToast } from '../adapters/toast.ts';
import { Watcher } from '../app/watcher.ts';
import { local, openTeam, projectFolder } from './compose.ts';
import { announcement } from './present.ts';
import { registerTools } from './tools.ts';

const CHECK_EVERY_MS = Number(process.env.TEAM_SYNC_CHECK_MS) || 30_000;

/** Keeps checking for messages for as long as Claude Code is open. */
async function watch(): Promise<never> {
  let watcher: Watcher | null = null;
  let watched = '';
  for (;;) {
    try {
      const team = await openTeam(projectFolder());
      if (team?.channel && watched !== team.settings.repository) {
        const { messenger, inbox, project } = team.channel;
        watched = team.settings.repository;
        watcher = new Watcher({ roster: team.roster, messenger, inbox, local, login: team.settings.login }, (messages) => {
          const title = announcement(messages);
          if (title) showToast(title, `פרויקט ${project.name} · פתחי את קלוד קוד כדי לקרוא`);
        });
      }
      await watcher?.check();
    } catch {
      // The next round tries again.
    }
    await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
  }
}

serveStdio(() => {
  const server = new McpServer({ name: 'team-sync', version: '0.1.0' });
  registerTools(server);
  return server;
});
process.stdin.on('close', () => process.exit(0));
void watch();
