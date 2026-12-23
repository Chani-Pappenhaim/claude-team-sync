import { text } from 'node:stream/consumers';
import { z } from 'zod';
import { currentConversation, openTeam } from './compose.ts';
import { sendingTools, type SendingTool } from './drafts.ts';
import { CONNECT_FIRST, SETUP_FIRST } from './present.ts';

const NETWORK_BUDGET_MS = 8000;
const inputSchema = z.object({ session_id: z.string(), tool_name: z.string(), tool_input: z.unknown() });

/** Has Claude Code ask the user, in every permission mode, before anything is sent. */
async function decide(): Promise<{ permissionDecision: 'ask' | 'deny'; permissionDecisionReason: string }> {
  try {
    const { session_id: id, tool_name: tool, tool_input: input } = inputSchema.parse(JSON.parse(await text(process.stdin)));
    const team = await openTeam({ ...currentConversation(), id }, NETWORK_BUDGET_MS);
    if (!team?.channel) return { permissionDecision: 'deny', permissionDecisionReason: team ? CONNECT_FIRST : SETUP_FIRST };
    const draft = sendingTools[tool.split('__').at(-1) as SendingTool].draft(input);
    return { permissionDecision: 'ask', permissionDecisionReason: await team.channel.approvals.show(draft) };
  } catch (error) {
    return { permissionDecision: 'deny', permissionDecisionReason: `Nothing was sent. ${error instanceof Error ? error.message : 'Unexpected problem.'}` };
  }
}

const output = { hookSpecificOutput: { hookEventName: 'PreToolUse', ...(await decide()) } };
process.stdout.write(JSON.stringify(output), () => process.exit(0));
