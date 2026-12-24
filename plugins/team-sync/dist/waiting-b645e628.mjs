// src/app/waiting.ts
const nameOf = (conversation) => `waiting/${encodeURIComponent(conversation)}`;
/** Marks a conversation as idle. Only the latest wait of a conversation counts. */
function startWaiting(local, conversation, wait) {
	local.write(nameOf(conversation), { wait });
	local.prune("waiting");
}
/** Ends the wait of a conversation in which work goes on, because news reaches it anyway. */
const stopWaiting = (local, conversation) => local.remove(nameOf(conversation));
const isWaiting = (local, conversation, wait) => local.read(nameOf(conversation))?.wait === wait;
/** Messages worth waking an idle conversation for. One that tags only others waits until the user writes. Each one wakes a single conversation on this computer. */
function newsToWakeFor({ messenger, inbox, local, user }) {
	const shown = inbox.shown();
	if (!shown) return [];
	const unclaimed = messenger.messages().filter((m) => !shown.has(m.id) && m.author !== user && m.kind !== "status" && !m.isForOthers).filter((m) => local.claim(`woken/${m.id}`));
	local.prune("woken");
	return unclaimed;
}
export { isWaiting, newsToWakeFor, startWaiting, stopWaiting };
