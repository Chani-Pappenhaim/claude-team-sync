import { z } from 'zod';
import type { LocalStore, Vault } from '../app/ports.ts';
import { connectionName } from '../app/workspaces.ts';
import { UserError } from '../core/errors.ts';
import { callSlack } from './slack-api.ts';

const RENEW_BEFORE_MS = 10 * 60_000;

const connectionSchema = z.object({
  clientId: z.string(), accessToken: z.string(), refreshToken: z.string(), expiresAt: z.number(),
  /** The permissions that Slack gave. */
  scopes: z.array(z.string()).default([]),
});
export type Connection = z.infer<typeof connectionSchema>;

const grant = z.object({ access_token: z.string(), refresh_token: z.string(), expires_in: z.number(), scope: z.string().default('') });
const grantAnswer = z.union([z.object({ authed_user: grant }).transform((a) => a.authed_user), grant]);

/** Reads the tokens from Slack's answer to a sign-in or a renewal. */
export function connectionFrom(clientId: string, answer: unknown): Connection {
  const found = grantAnswer.safeParse(answer);
  if (!found.success) throw new UserError('Slack did not return a renewable connection. Check that token rotation is on in the Slack app.');
  const { access_token: accessToken, refresh_token: refreshToken, expires_in, scope } = found.data;
  return { clientId, accessToken, refreshToken, expiresAt: Date.now() + expires_in * 1000, scopes: scope.split(',').filter(Boolean) };
}

/** Keeps the user's connection to one Slack workspace protected on this computer and renews it in time. */
export class SlackSession {
  private readonly parts: { local: LocalStore; vault: Vault; site: string; workspace: string };
  /** The last opened record, so that it is not opened again for every request. */
  private opened: { sealed: string; connection: Connection } | null = null;

  constructor(parts: SlackSession['parts']) {
    this.parts = parts;
  }

  async save(connection: Connection): Promise<void> {
    const sealed = await this.parts.vault.protect(JSON.stringify(connection));
    this.parts.local.write(this.record, { sealed });
    this.opened = { sealed, connection };
  }

  /** Gives a working token. A token that Slack rejected is replaced. */
  async token(rejected?: string): Promise<string> {
    const isUsable = (c: Connection) => c.accessToken !== rejected && c.expiresAt - Date.now() > RENEW_BEFORE_MS;
    const current = await this.open();
    if (isUsable(current)) return current.accessToken;
    // A renewal key works once, so only one program at a time may use it.
    return this.parts.local.exclusive(`renewing-${this.parts.workspace}`, async () => {
      const latest = await this.open();
      if (isUsable(latest)) return latest.accessToken;
      const renewed = connectionFrom(latest.clientId, await callSlack({
        site: this.parts.site,
        method: 'oauth.v2.access',
        params: { client_id: latest.clientId, grant_type: 'refresh_token', refresh_token: latest.refreshToken },
      }));
      await this.save(renewed);
      return renewed.accessToken;
    });
  }

  forget(): void {
    this.parts.local.remove(this.record);
    this.opened = null;
  }

  private get record(): string {
    return connectionName(this.parts.workspace);
  }

  private async open(): Promise<Connection> {
    const record = this.parts.local.read<{ sealed: string }>(this.record);
    if (!record) throw new UserError('This computer is not connected to Slack. Run the team-sync setup.');
    if (this.opened?.sealed !== record.sealed) {
      this.opened = { sealed: record.sealed, connection: connectionSchema.parse(JSON.parse(await this.parts.vault.reveal(record.sealed))) };
    }
    return this.opened.connection;
  }
}
