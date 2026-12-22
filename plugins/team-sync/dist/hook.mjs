import { text } from "node:stream/consumers";
import { _enum, announcement, contextFor, object, openTeam, projectFolder, string } from "./present-dd3a6ad7.mjs";
// src/entry/hook.ts
const NETWORK_BUDGET_MS = 6e3;
const STALE_MS = 6e4;
const inputSchema = object({
	session_id: string(),
	hook_event_name: _enum([
		"SessionStart",
		"UserPromptSubmit",
		"PostToolUse"
	]),
	cwd: string().optional(),
	agent_id: string().optional()
});
/** Updates the local copy, giving up quietly when the network is slow or absent. */
async function refresh({ roster, channel }, event) {
	if (event === "PostToolUse" || !channel) return;
	const work = event === "SessionStart" ? [roster.members(), channel.messenger.sync(true)] : [channel.messenger.syncIfOlderThan(STALE_MS)];
	await Promise.race([Promise.allSettled(work), new Promise((resolve) => setTimeout(resolve, NETWORK_BUDGET_MS))]);
}
async function run(input) {
	if (input.agent_id) return null;
	const team = await openTeam(process.env.CLAUDE_PROJECT_DIR ? projectFolder() : input.cwd ?? projectFolder(), NETWORK_BUDGET_MS);
	if (!team?.channel) return null;
	await refresh(team, input.hook_event_name);
	const { inbox, project } = team.channel;
	const fresh = inbox.take(input.session_id);
	const overview = input.hook_event_name === "SessionStart" ? inbox.overview() : null;
	const context = contextFor(fresh, overview, team.roster.known(), input.hook_event_name === "PostToolUse");
	if (!context) return null;
	const notice = announcement(fresh);
	return {
		...notice && { systemMessage: `📬 ${notice} (${project.name})` },
		hookSpecificOutput: {
			hookEventName: input.hook_event_name,
			additionalContext: context
		}
	};
}
try {
	const output = await run(inputSchema.parse(JSON.parse(await text(process.stdin))));
	if (output) await new Promise((resolve) => process.stdout.write(JSON.stringify(output), resolve));
} catch (error) {
	process.stderr.write(`team-sync: ${error instanceof Error ? error.message : "unexpected problem"}\n`);
}
process.exit(0);
export {};
