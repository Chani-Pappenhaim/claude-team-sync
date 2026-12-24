import { text } from 'node:stream/consumers';
import { z } from 'zod';
import { hearUser, previewed } from '../app/approvals.ts';
import { stopWaiting } from '../app/waiting.ts';
import { currentConversation, local, noteConversation, openTeam, type Team, workspaces } from './compose.ts';
import { announcement, contextFor } from './present.ts';

const NETWORK_BUDGET_MS = 6000;
const STALE_MS = 60_000;
const RECENT_MS = 10_000;

const inputSchema = z.object({
  session_id: z.string(),
  hook_event_name: z.enum(['SessionStart', 'UserPromptSubmit', 'PostToolUse']),
  agent_id: z.string().optional(),
  prompt: z.string().optional(),
  tool_name: z.string().optional(),
});
type HookInput = z.infer<typeof inputSchema>;

/** Updates the local copy, giving up quietly when the network is slow or absent. */
async function refresh({ channel }: Team, event: HookInput['hook_event_name']): Promise<void> {
  if (event === 'PostToolUse' || !channel) return;
  const work = channel.messenger.sync(event === 'SessionStart' ? { olderThanMs: RECENT_MS, rooms: 5 } : { olderThanMs: STALE_MS, rooms: 1 });
  await Promise.race([work.catch(() => {}), new Promise((resolve) => setTimeout(resolve, NETWORK_BUDGET_MS))]);
}

const REOPEN = '"הצוות שלי" התעדכן. שיחות שהיו פתוחות לפני העדכון צריך לסגור ולפתוח מחדש, כדי שימשיכו לקבל הודעות.';

const PREVIEW = /^mcp__.*team-sync.*__preview$/;
const APPROVED = 'The user approved the last previewed draft in words. Send it now with the same tool and exactly the same input.';

async function run(input: HookInput): Promise<object | null> {
  if (input.agent_id) return null;
  // First of all, so that a slow network cannot lose what the user wrote.
  const isApproved = input.hook_event_name === 'UserPromptSubmit' && hearUser(local, input.session_id, input.prompt ?? '');
  const shown = input.tool_name && PREVIEW.test(input.tool_name) ? previewed(local, input.session_id) : null;
  const output = await news(input).catch((error: unknown) => {
    if (!isApproved && !shown) throw error;
    return null;
  });
  const notices = [workspaces.takeMoved() && REOPEN, shown, output?.systemMessage].filter(Boolean);
  const context = [isApproved && APPROVED, output?.hookSpecificOutput.additionalContext].filter(Boolean);
  if (notices.length === 0 && context.length === 0) return null;
  return {
    ...(notices.length > 0 && { systemMessage: notices.join('\n') }),
    ...(context.length > 0 && { hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: context.join('\n') } }),
  };
}

async function news(input: HookInput): Promise<{ systemMessage?: string; hookSpecificOutput: { additionalContext: string } } | null> {
  if (input.hook_event_name === 'SessionStart') noteConversation(input.session_id);
  if (input.hook_event_name === 'UserPromptSubmit') stopWaiting(local, input.session_id);
  const team = await openTeam({ ...currentConversation(), id: input.session_id }, NETWORK_BUDGET_MS);
  if (!team?.channel) return null;
  await refresh(team, input.hook_event_name);
  const { inbox, project, roster } = team.channel;
  // Several actions can end together, and each message is announced once.
  const fresh = await local.exclusive(`showing-${encodeURIComponent(input.session_id)}`, async () => inbox.take(input.session_id));
  const overview = input.hook_event_name === 'SessionStart' ? inbox.overview() : null;
  const context = contextFor(fresh, overview, roster.known(), input.hook_event_name === 'PostToolUse' ? 'working' : 'prompt');
  if (!context) return null;
  const notice = announcement(fresh);
  return {
    ...(notice && { systemMessage: `📬 ${notice} (${project.name})` }),
    hookSpecificOutput: { additionalContext: context },
  };
}

// A messaging problem must never interrupt the user's own work.
try {
  const output = await run(inputSchema.parse(JSON.parse(await text(process.stdin))));
  if (output) await new Promise((resolve) => process.stdout.write(JSON.stringify(output), resolve));
} catch (error) {
  process.stderr.write(`team-sync: ${error instanceof Error ? error.message : 'unexpected problem'}\n`);
}
process.exit(0);
