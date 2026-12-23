import type { LocalStore } from './ports.ts';

const EVERY_MS = 6 * 60 * 60_000;
const NAME = 'updated';

/** Whether the person, or her organization, turned off updates in Claude Code. */
function isTurnedOff(settings: NodeJS.ProcessEnv): boolean {
  // The desktop app always sets DISABLE_AUTOUPDATER, because it updates Claude Code itself.
  const isAutoUpdaterOff = settings.DISABLE_AUTOUPDATER && settings.CLAUDE_CODE_ENTRYPOINT !== 'claude-desktop';
  return !!(settings.DISABLE_UPDATES || isAutoUpdaterOff || settings.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC);
}

/** Looks for a newer version a few times a day, once for all the conversations on this computer. */
export async function keepUpdated(local: LocalStore, update: () => Promise<void>, settings: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (isTurnedOff(settings)) return;
  const isDue = () => Date.now() - (local.read<{ at: number }>(NAME)?.at ?? 0) >= EVERY_MS;
  if (!isDue()) return;
  await local.exclusive('updating', async () => {
    if (!isDue()) return;
    local.write(NAME, { at: Date.now() });
    await update();
  });
}
