import { randomUUID } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { isWaiting, newsToWakeFor, startWaiting } from '../app/waiting.ts';
import { currentConversation, local, openTeam } from './compose.ts';
import { announcement, contextFor } from './present.ts';

const LOOK_EVERY_MS = 2000;
/** Tells Claude Code to wake the conversation and pass on what was written to the error output. */
const WAKE = 2;

const inputSchema = z.object({ session_id: z.string(), agent_id: z.string().optional() });

function isRunning(program: number): boolean {
  try {
    return process.kill(program, 0);
  } catch {
    return false;
  }
}

/** Waits while the conversation is idle, and returns what to tell Claude once a teammate writes. */
async function wait(conversation: string): Promise<string | null> {
  const mine = randomUUID();
  const claude = process.ppid;
  startWaiting(local, conversation, mine);
  while (isRunning(claude) && isWaiting(local, conversation, mine)) {
    const team = await openTeam({ ...currentConversation(), id: conversation });
    if (!team?.channel) return null;
    const { messenger, inbox, roster, project, settings } = team.channel;
    const news = newsToWakeFor({ messenger, inbox, local, user: settings.user });
    if (news.length > 0) {
      const quiet = inbox.take(conversation).filter((m) => (m.isForOthers || m.editedAt !== null) && !news.some((n) => n.id === m.id));
      return `📬 ${announcement(news)} (${project.name})\n${contextFor([...news, ...quiet], null, roster.known(), 'idle')}`;
    }
    await sleep(LOOK_EVERY_MS);
  }
  return null;
}

// A messaging problem must never interrupt the user's own work.
try {
  const { session_id: conversation, agent_id: helper } = inputSchema.parse(JSON.parse(await text(process.stdin)));
  const news = helper ? null : await wait(conversation);
  if (news) {
    await new Promise((resolve) => process.stderr.write(news, resolve));
    process.exit(WAKE);
  }
} catch {
  // The message still appears the next time the user writes.
}
process.exit(0);
