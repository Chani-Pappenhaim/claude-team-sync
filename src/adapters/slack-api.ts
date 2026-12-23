import { z } from 'zod';
import { ChatError, UserError } from '../core/errors.ts';
import { useSystemCertificates } from './certificates.ts';

export const SLACK = 'https://slack.com';

const RECONNECT = 'The connection to Slack has ended. Run the team-sync setup again to reconnect.';
const REASONS: Record<string, string> = {
  invalid_auth: RECONNECT,
  token_expired: RECONNECT,
  token_revoked: RECONNECT,
  account_inactive: RECONNECT,
  invalid_refresh_token: RECONNECT,
  invalid_client_id: 'Slack does not know this Client ID. Copy it again from the Basic Information page of the Slack app.',
  missing_scope: 'The Slack app lacks a permission. Update it from slack/app-manifest.json and run setup again.',
  ratelimited: 'Slack asked to slow down. Try again in a minute.',
  channel_not_found: 'This Slack conversation does not exist, or you are not part of it.',
  not_in_channel: 'You are not part of this Slack channel.',
  is_archived: 'This Slack channel is closed (archived).',
  cant_delete_message: 'Slack lets only the author or a workspace admin delete this message.',
  restricted_action: 'The settings of this Slack workspace do not allow you to do this. Ask a workspace admin.',
  cant_kick_from_channel: 'Slack does not allow removing this person from the channel.',
  message_not_found: 'This message no longer exists in Slack.',
};

const envelope = z.looseObject({ ok: z.boolean(), error: z.string().optional() });

export class RateLimitError extends ChatError {
  readonly retryAfterMs: number;

  constructor(retryAfterMs: number) {
    super('ratelimited', REASONS.ratelimited!);
    this.retryAfterMs = retryAfterMs;
  }
}

export interface SlackRequest {
  site: string;
  method: string;
  params?: Record<string, string>;
  token?: string;
  timeoutMs?: number;
}

/** Sends one request to Slack and explains refusals. */
export async function callSlack({ site, method, params = {}, token, timeoutMs = 10_000 }: SlackRequest): Promise<unknown> {
  useSystemCertificates();
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${site}/api/${method}`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8', ...(token && { authorization: `Bearer ${token}` }) },
      body: new URLSearchParams(params),
    });
    body = response.status === 429 ? null : await response.json();
  } catch {
    throw new UserError('Slack could not be reached. Check the internet connection or the content filter.');
  }
  if (response.status === 429) throw new RateLimitError((Number(response.headers.get('retry-after')) || 30) * 1000);
  const result = envelope.safeParse(body);
  if (!result.success) throw new UserError(`Slack gave an unexpected answer (${response.status}).`);
  if (!result.data.ok) {
    const code = result.data.error ?? 'unknown';
    throw new ChatError(code, REASONS[code] ?? `Slack refused the request (${code}).`);
  }
  return result.data;
}
