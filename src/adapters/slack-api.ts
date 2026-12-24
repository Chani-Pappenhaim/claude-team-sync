import { z } from 'zod';
import { ChatError, UserError } from '../core/errors.ts';
import { useSystemCertificates } from './certificates.ts';

export const SLACK = 'https://slack.com';

const FILES_SITE = 'https://files.slack.com';
const FILE_TIMEOUT_MS = 120_000;
const UNREACHABLE = 'Slack could not be reached. Check the internet connection or the content filter.';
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
  cant_update_message: 'Slack lets only the author edit this message.',
  edit_window_closed: 'This Slack workspace no longer allows editing this message, because too much time has passed. Offer to send a new message instead.',
  msg_too_long: 'The text is too long for Slack.',
  restricted_action: 'The settings of this Slack workspace do not allow you to do this. Ask a workspace admin.',
  cant_kick_from_channel: 'Slack does not allow removing this person from the channel.',
  storage_limit_reached: 'This Slack workspace has no room for more files.',
  file_upload_size_restricted: 'This Slack workspace does not allow files of this size.',
  file_uploads_disabled: 'This Slack workspace does not allow sending files.',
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
    throw new UserError(UNREACHABLE);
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

/** Refuses any address outside Slack's own file site, so that nothing leads the connection or a file elsewhere. */
function fileAddress(site: string, address: string): URL {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (!url || url.origin !== (site === SLACK ? FILES_SITE : site)) throw new UserError('This file is not kept in Slack, so it is not opened here. The user can open it from the message in Slack.');
  return url;
}

async function exchangeFile(url: URL, init: RequestInit): Promise<Response> {
  useSystemCertificates();
  try {
    return await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(FILE_TIMEOUT_MS) });
  } catch {
    throw new UserError(UNREACHABLE);
  }
}

export async function uploadFile(site: string, address: string, bytes: Uint8Array): Promise<void> {
  const response = await exchangeFile(fileAddress(site, address), { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(bytes) });
  await response.body?.cancel();
  if (response.status !== 200) throw new UserError(`The file was not sent. Slack or the content filter refused it (${response.status}).`);
}

/** Brings a file, giving up as soon as it is larger than allowed. */
export async function downloadFile(site: string, address: string, token: string, maxBytes: number): Promise<Uint8Array> {
  const response = await exchangeFile(fileAddress(site, address), { headers: { authorization: `Bearer ${token}` } });
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    throw new UserError(`The file could not be opened. Slack or the content filter refused it (${response.status}).`);
  }
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const part of response.body) {
      size += part.length;
      if (size > maxBytes) break;
      parts.push(part);
    }
  } catch {
    throw new UserError(UNREACHABLE);
  }
  if (size > maxBytes) throw new UserError('The file is too large to open here. The user can open it in Slack.');
  return Buffer.concat(parts);
}
