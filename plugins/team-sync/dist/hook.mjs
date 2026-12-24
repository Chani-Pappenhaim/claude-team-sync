import { text } from "node:stream/consumers";
import { stopWaiting } from "./waiting-b645e628.mjs";
import { _enum, currentConversation, local, noteConversation, object, openTeam, string, workspaces } from "./compose-481f7032.mjs";
import { announcement, contextFor } from "./present-120aae6b.mjs";
// src/entry/hook.ts
const NETWORK_BUDGET_MS = 6e3;
const STALE_MS = 6e4;
const RECENT_MS = 1e4;
const inputSchema = object({
	session_id: string(),
	hook_event_name: _enum([
		"SessionStart",
		"UserPromptSubmit",
		"PostToolUse"
	]),
	agent_id: string().optional()
});
/** Updates the local copy, giving up quietly when the network is slow or absent. */
async function refresh({ channel }, event) {
	if (event === "PostToolUse" || !channel) return;
	const work = channel.messenger.sync(event === "SessionStart" ? {
		olderThanMs: RECENT_MS,
		rooms: 5
	} : {
		olderThanMs: STALE_MS,
		rooms: 1
	});
	await Promise.race([work.catch(() => {}), new Promise((resolve) => setTimeout(resolve, NETWORK_BUDGET_MS))]);
}
const REOPEN = "\"הצוות שלי\" התעדכן. שיחות שהיו פתוחות לפני העדכון צריך לסגור ולפתוח מחדש, כדי שימשיכו לקבל הודעות.";
async function run(input) {
	if (input.agent_id) return null;
	const output = await news(input);
	return workspaces.takeMoved() ? {
		...output,
		systemMessage: [REOPEN, output?.systemMessage].filter(Boolean).join("\n")
	} : output;
}
async function news(input) {
	if (input.hook_event_name === "SessionStart") noteConversation(input.session_id);
	if (input.hook_event_name === "UserPromptSubmit") stopWaiting(local, input.session_id);
	const team = await openTeam({
		...currentConversation(),
		id: input.session_id
	}, NETWORK_BUDGET_MS);
	if (!team?.channel) return null;
	await refresh(team, input.hook_event_name);
	const { inbox, project, roster } = team.channel;
	const fresh = await local.exclusive(`showing-${encodeURIComponent(input.session_id)}`, async () => inbox.take(input.session_id));
	const overview = input.hook_event_name === "SessionStart" ? inbox.overview() : null;
	const context = contextFor(fresh, overview, roster.known(), input.hook_event_name === "PostToolUse" ? "working" : "prompt");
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
