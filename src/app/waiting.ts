import type { Inbox } from './inbox.ts';
import type { Messenger, TeamMessage } from './messenger.ts';
import type { LocalStore } from './ports.ts';

const nameOf = (conversation: string) => `waiting/${encodeURIComponent(conversation)}`;

/** Marks a conversation as idle. Only the latest wait of a conversation counts. */
export function startWaiting(local: LocalStore, conversation: string, wait: string): void {
  local.write(nameOf(conversation), { wait });
  local.prune('waiting');
}

/** Ends the wait of a conversation in which work goes on, because news reaches it anyway. */
export const stopWaiting = (local: LocalStore, conversation: string) => local.remove(nameOf(conversation));

export const isWaiting = (local: LocalStore, conversation: string, wait: string) =>
  local.read<{ wait: string }>(nameOf(conversation))?.wait === wait;

/** Messages worth waking an idle conversation for. One that tags only others waits until the user writes. Each one wakes a single conversation on this computer. */
export function newsToWakeFor({ messenger, inbox, local, user }: { messenger: Messenger; inbox: Inbox; local: LocalStore; user: string }): TeamMessage[] {
  const shown = inbox.shown();
  if (!shown) return [];
  const fresh = messenger.messages().filter((m) => !shown.has(m.id) && m.author !== user && m.kind !== 'status' && !m.isForOthers);
  const unclaimed = fresh.filter((m) => local.claim(`woken/${m.id}`));
  local.prune('woken');
  return unclaimed;
}
