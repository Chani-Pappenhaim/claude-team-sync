// Checks that a Slack workspace supports everything the plugin needs.
// Usage: node scripts/slack-check.mjs <client-id>
// Tokens stay in memory and are never printed or saved.
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import tls from 'node:tls';

const manifest = JSON.parse(readFileSync(new URL('../slack/app-manifest.json', import.meta.url), 'utf8'));
const scopes = manifest.oauth_config.scopes.user;
const clientId = process.argv[2] ?? '';
const testSite = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.SLACK_CHECK_TEST_SITE ?? '') ? process.env.SLACK_CHECK_TEST_SITE : null;
// Tests use an address of their own, because the team's window may be open.
const redirect = testSite ? 'http://localhost:41794/slack' : manifest.oauth_config.redirect_urls[0];
const site = testSite ?? 'https://slack.com';
const SIGN_IN_MS = 10 * 60_000;

if (!/^\d+\.\d+$/.test(clientId)) {
  console.error('Pass the Client ID of the Slack app, for example: node scripts/slack-check.mjs 123.456');
  process.exit(2);
}

// Trusts the certificates that Windows trusts, so that filtered networks work
tls.setDefaultCACertificates([...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]);

let token = '';

async function slack(method, params = {}) {
  const response = await fetch(`${site}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(token && { authorization: `Bearer ${token}` }) },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20_000),
  });
  const result = await response.json();
  if (!result.ok) throw new Error(`${method}: ${result.error}`);
  return result;
}

// Waits for the browser to come back with a one-time sign-in code
function waitForCode(state, onReady) {
  return new Promise((resolve, reject) => {
    const { port, pathname } = new URL(redirect);
    const server = createServer((request, response) => {
      const url = new URL(request.url, redirect);
      if (url.pathname !== pathname || url.searchParams.get('state') !== state) return void response.writeHead(404).end();
      const code = url.searchParams.get('code');
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' });
      response.end(code ? 'החיבור הצליח. אפשר לסגור את החלון ולחזור לקלוד.' : 'החיבור לא אושר. אפשר לסגור את החלון.');
      finish();
      if (code) resolve(code);
      else reject(new Error(`sign-in: ${url.searchParams.get('error')}`));
    });
    const timer = setTimeout(() => {
      finish();
      reject(new Error('sign-in: nobody approved the connection in time'));
    }, SIGN_IN_MS);
    const finish = () => {
      clearTimeout(timer);
      server.close();
    };
    server.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    server.listen(Number(port), 'localhost', onReady);
  });
}

async function signIn() {
  const verifier = randomBytes(48).toString('base64url');
  const state = randomBytes(24).toString('base64url');
  const address = `${site}/oauth/v2/authorize?${new URLSearchParams({
    client_id: clientId,
    scope: '',
    user_scope: scopes.join(','),
    redirect_uri: redirect,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  })}`;
  const code = await waitForCode(state, () => {
    console.log(`Approve the connection in the browser:\n${address}\n`);
    if (!testSite) execFile('rundll32', ['url.dll,FileProtocolHandler', address], () => {});
  });
  const result = await slack('oauth.v2.access', {
    client_id: clientId, code, code_verifier: verifier, redirect_uri: redirect, grant_type: 'authorization_code',
  });
  const user = result.authed_user;
  if (!user?.access_token) throw new Error('sign-in: Slack returned no user token');
  token = user.access_token;
  return user;
}

let failures = 0;

async function check(name, action) {
  try {
    const note = await action();
    console.log(`PASS  ${name}${note ? ` (${note})` : ''}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name} -> ${error.message}`);
  }
}

function expect(condition, problem) {
  if (!condition) throw new Error(problem);
}

let user;
await check('sign in through localhost without a secret', async () => {
  user = await signIn();
});
if (!user) process.exit(1);

await check('renew the connection without a secret', async () => {
  expect(user.refresh_token, 'Slack returned no refresh token');
  const result = await slack('oauth.v2.access', { client_id: clientId, grant_type: 'refresh_token', refresh_token: user.refresh_token });
  const renewed = result.authed_user?.access_token ?? result.access_token;
  expect(renewed, 'Slack returned no new token');
  token = renewed;
  return `lasts ${result.authed_user?.expires_in ?? result.expires_in} seconds`;
});

let me;
await check('identify the signed-in person', async () => {
  me = (await slack('auth.test')).user_id;
});

let channel;
await check('create a private channel', async () => {
  channel = (await slack('conversations.create', { name: `team-sync-check-${Date.now()}`, is_private: 'true' })).channel;
  expect(channel.creator === me, 'the creator is not the signed-in person');
});

if (channel) {
  let first;
  await check('post under the person\'s own name', async () => {
    first = await slack('chat.postMessage', { channel: channel.id, text: 'Team Sync check: message' });
    expect(first.message.user === me, `the author is ${first.message.user}`);
  });
  await check('read new messages and see how thread answers arrive', async () => {
    expect(first, 'there is no message to answer');
    const answer = await slack('chat.postMessage', { channel: channel.id, text: 'Team Sync check: answer', thread_ts: first.ts });
    const history = await slack('conversations.history', { channel: channel.id, limit: '50' });
    expect(history.messages.some((m) => m.ts === first.ts), 'the message is missing from the history');
    const thread = await slack('conversations.replies', { channel: channel.id, ts: first.ts });
    expect(thread.messages.some((m) => m.ts === answer.ts), 'the answer is missing from the thread');
    return history.messages.some((m) => m.ts === answer.ts) ? 'answers appear in the history' : 'answers need a separate request';
  });
  await check('hidden details on a message (optional)', async () => {
    const metadata = JSON.stringify({ event_type: 'team_sync_check', event_payload: { kind: 'question' } });
    const sent = await slack('chat.postMessage', { channel: channel.id, text: 'Team Sync check: details', metadata });
    const history = await slack('conversations.history', { channel: channel.id, limit: '50', include_all_metadata: 'true' });
    expect(history.messages.find((m) => m.ts === sent.ts)?.metadata?.event_payload?.kind === 'question', 'the details did not come back');
  });
}

await check('send and read a direct message to yourself', async () => {
  const { channel: direct } = await slack('conversations.open', { users: me });
  const sent = await slack('chat.postMessage', { channel: direct.id, text: 'Team Sync check: direct message' });
  const history = await slack('conversations.history', { channel: direct.id, limit: '5' });
  const found = history.messages.some((m) => m.ts === sent.ts);
  await slack('chat.delete', { channel: direct.id, ts: sent.ts });
  expect(found, 'the message is missing from the history');
});

if (channel) {
  await check('close the test channel', async () => {
    await slack('conversations.archive', { channel: channel.id });
  });
}
await check('disconnect', async () => {
  await slack('auth.revoke');
});

console.log(failures === 0 ? '\nEverything works.' : `\n${failures} checks failed.`);
process.exitCode = failures === 0 ? 0 : 1;
