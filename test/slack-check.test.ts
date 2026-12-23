import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

type Params = Record<string, string>;
let server: Server;

afterEach(() => new Promise((resolve) => server.close(resolve)));

/** Answers like Slack; `refuse` maps a method to the error it returns. */
async function startSlack(refuse: Record<string, string> = {}) {
  const calls: { method: string; params: Params }[] = [];
  const messages: Record<string, unknown>[] = [];
  const answers: Record<string, (p: Params) => object> = {
    'oauth.v2.access': () => ({ authed_user: { id: 'U1', access_token: 'secret-token', refresh_token: 'secret-refresh', expires_in: 43200 } }),
    'auth.test': () => ({ user_id: 'U1' }),
    'conversations.create': () => ({ channel: { id: 'G1', creator: 'U1' } }),
    'conversations.open': () => ({ channel: { id: 'D1' } }),
    'chat.postMessage': (p) => {
      const message = { ...p, ts: `${messages.length + 1}.0`, user: 'U1', ...(p.metadata && { metadata: JSON.parse(p.metadata) }) };
      messages.push(message);
      return { ts: message.ts, message };
    },
    'conversations.history': (p) => ({ messages: messages.filter((m) => m.channel === p.channel && !m.thread_ts) }),
    'conversations.replies': (p) => ({ messages: messages.filter((m) => m.ts === p.ts || m.thread_ts === p.ts) }),
  };
  server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const method = request.url!.replace('/api/', '');
    const params = Object.fromEntries(new URLSearchParams(body));
    calls.push({ method, params });
    const error = refuse[method === 'oauth.v2.access' ? params.grant_type! : method];
    response.end(JSON.stringify(error ? { ok: false, error } : { ok: true, ...answers[method]?.(params) }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { site: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls };
}

/** Runs the script and approves (or declines) the connection like a browser would. */
function run(site: string, comeBack: (address: URL) => Promise<unknown>) {
  return new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, ['scripts/slack-check.mjs', '12.34'], { env: { ...process.env, SLACK_CHECK_TEST_SITE: site } });
    let output = '';
    let answered = false;
    const collect = (chunk: Buffer) => {
      output += chunk;
      const address = /^http:\S+(?=\n)/m.exec(output)?.[0];
      if (address && !answered) {
        answered = true;
        void comeBack(new URL(address));
      }
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('close', (code) => resolve({ code, output }));
  });
}

const back = (address: URL, params: Params) => fetch(`${address.searchParams.get('redirect_uri')}?${new URLSearchParams(params)}`);
const approve = (address: URL) => back(address, { code: 'one-time', state: address.searchParams.get('state')! });

describe('Feature: checking a Slack workspace', () => {
  it('Given a suitable workspace, when the person approves, then every check passes and no token is shown', async () => {
    const { site, calls } = await startSlack();
    let challenge = '';
    const { code, output } = await run(site, (address) => {
      challenge = address.searchParams.get('code_challenge')!;
      return approve(address);
    });
    expect(output).toContain('Everything works.');
    expect(output).not.toMatch(/FAIL|secret-/);
    expect(code).toBe(0);
    const exchange = calls[0]!.params;
    expect(createHash('sha256').update(exchange.code_verifier!).digest('base64url')).toBe(challenge);
    expect(calls.some((c) => 'client_secret' in c.params)).toBe(false);
    expect(calls.slice(-2).map((c) => c.method)).toEqual(['conversations.archive', 'auth.revoke']);
  });

  it('Given a forged return address, when its state is wrong, then it is ignored and the real approval still works', async () => {
    const { site, calls } = await startSlack();
    let forgedStatus = 0;
    const { code } = await run(site, async (address) => {
      forgedStatus = (await back(address, { code: 'forged', state: 'wrong' })).status;
      await approve(address);
    });
    expect(forgedStatus).toBe(404);
    expect(calls[0]!.params.code).toBe('one-time');
    expect(code).toBe(0);
  });

  it('Given the person declines, then the check stops without contacting Slack', async () => {
    const { site, calls } = await startSlack();
    const { code, output } = await run(site, (address) => back(address, { error: 'access_denied', state: address.searchParams.get('state')! }));
    expect(output).toContain('access_denied');
    expect(calls).toEqual([]);
    expect(code).toBe(1);
  });

  it('Given one ability is missing, then it is reported and the test channel is still closed', async () => {
    const { site, calls } = await startSlack({ refresh_token: 'bad_client_secret' });
    const { code, output } = await run(site, approve);
    expect(output).toContain('FAIL  renew the connection without a secret -> oauth.v2.access: bad_client_secret');
    expect(output).toContain('1 checks failed.');
    expect(calls.map((c) => c.method)).toContain('conversations.archive');
    expect(code).toBe(1);
  });
});
