import type { LocalStore } from './ports.ts';

const EVERY_MS = 6 * 60 * 60_000;
const NAME = 'updated';

/** Looks for a newer version a few times a day, once for all the conversations on this computer. */
export async function keepUpdated(local: LocalStore, update: () => Promise<void>, settings: NodeJS.ProcessEnv = process.env): Promise<void> {
  // The person, or her organization, may have turned off updates in Claude Code.
  if (settings.DISABLE_UPDATES || settings.DISABLE_AUTOUPDATER || settings.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC) return;
  const isDue = () => Date.now() - (local.read<{ at: number }>(NAME)?.at ?? 0) >= EVERY_MS;
  if (!isDue()) return;
  await local.exclusive('updating', async () => {
    if (!isDue()) return;
    local.write(NAME, { at: Date.now() });
    await update();
  });
}
