import { text } from "node:stream/consumers";
import { currentConversation, object, openTeam, string, unknown } from "./compose-736a78d0.mjs";
import { sendingTools } from "./drafts-bf39f3d4.mjs";
import { CONNECT_FIRST, SETUP_FIRST } from "./present-120aae6b.mjs";
// src/entry/approve.ts
const NETWORK_BUDGET_MS = 8e3;
const inputSchema = object({
	session_id: string(),
	tool_name: string(),
	tool_input: unknown()
});
/** Has Claude Code ask the user, in every permission mode, before anything is sent, unless she approved exactly this in words. */
async function decide() {
	try {
		const { session_id: id, tool_name: tool, tool_input: input } = inputSchema.parse(JSON.parse(await text(process.stdin)));
		const team = await openTeam({
			...currentConversation(),
			id
		}, NETWORK_BUDGET_MS);
		if (!team?.channel) return {
			permissionDecision: "deny",
			permissionDecisionReason: team ? CONNECT_FIRST : SETUP_FIRST
		};
		const draft = sendingTools[tool.split("__").at(-1)].draft(input);
		const { description, isApproved } = await team.channel.approvals.request(draft, id);
		return {
			permissionDecision: isApproved ? "allow" : "ask",
			permissionDecisionReason: description
		};
	} catch (error) {
		return {
			permissionDecision: "deny",
			permissionDecisionReason: `Nothing was sent. ${error instanceof Error ? error.message : "Unexpected problem."}`
		};
	}
}
const output = { hookSpecificOutput: {
	hookEventName: "PreToolUse",
	...await decide()
} };
process.stdout.write(JSON.stringify(output), () => process.exit(0));
export {};
