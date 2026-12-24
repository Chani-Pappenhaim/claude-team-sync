import { randomUUID } from "node:crypto";
import { text } from "node:stream/consumers";
import { setTimeout } from "node:timers/promises";
import { isWaiting, newsToWakeFor, startWaiting } from "./waiting-b645e628.mjs";
import { currentConversation, local, object, openTeam, string } from "./compose-736a78d0.mjs";
import { announcement, contextFor } from "./present-120aae6b.mjs";
// src/entry/wait.ts
const LOOK_EVERY_MS = 2e3;
/** Tells Claude Code to wake the conversation and pass on what was written to the error output. */
const WAKE = 2;
const inputSchema = object({
	session_id: string(),
	agent_id: string().optional()
});
function isRunning(program) {
	try {
		return process.kill(program, 0);
	} catch {
		return false;
	}
}
/** Waits while the conversation is idle, and returns what to tell Claude once a teammate writes. */
async function wait(conversation) {
	const mine = randomUUID();
	const claude = process.ppid;
	startWaiting(local, conversation, mine);
	while (isRunning(claude) && isWaiting(local, conversation, mine)) {
		const team = await openTeam({
			...currentConversation(),
			id: conversation
		});
		if (!team?.channel) return null;
		const { messenger, inbox, roster, project, settings } = team.channel;
		const news = newsToWakeFor({
			messenger,
			inbox,
			local,
			user: settings.user
		});
		if (news.length > 0) {
			const quiet = inbox.take(conversation).filter((m) => (m.isForOthers || m.editedAt !== null) && !news.some((n) => n.id === m.id));
			return `📬 ${announcement(news)} (${project.name})\n${contextFor([...news, ...quiet], null, roster.known(), "idle")}`;
		}
		await setTimeout(LOOK_EVERY_MS);
	}
	return null;
}
try {
	const { session_id: conversation, agent_id: helper } = inputSchema.parse(JSON.parse(await text(process.stdin)));
	const news = helper ? null : await wait(conversation);
	if (news) {
		await new Promise((resolve) => process.stderr.write(news, resolve));
		process.exit(WAKE);
	}
} catch {}
process.exit(0);
export {};
