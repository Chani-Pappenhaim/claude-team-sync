import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import type { Welcome } from '../../src/adapters/join-pages.ts';
import { SlackSession } from '../../src/adapters/slack-session.ts';
import { signInToSlack } from '../../src/adapters/slack-sign-in.ts';
import type { Vault } from '../../src/app/ports.ts';
import { UserError } from '../../src/core/errors.ts';
import { FakeSlack } from '../support/fake-slack.ts';
import { temporaryFolder } from '../support/team.ts';

const vault: Vault = {
  protect: async (text) => Buffer.from(text).toString('base64'),
  reveal: async (sealed) => Buffer.from(sealed, 'base64').toString(),
};
const welcome: Welcome = { name: 'נועה <b>', workspaceName: 'הצוות', projectName: 'app', isInChannel: false };
let slack: FakeSlack;
let site = '';
let port = 0;

beforeEach(async () => {
  slack = new FakeSlack();
  site = await slack.start();
  const probe = new FakeSlack();
  await probe.start();
  port = probe.port;
  await probe.stop();
});
afterEach(async () => {
  vi.useRealTimers();
  await slack.stop();
});

const text = async (response: Promise<Response>) => (await response).text();
const linkIn = (page: string) => /class="button" href="([^"]+)"/.exec(page)![1]!.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));

/** Joins while the given steps play the person at the browser. */
async function join(steps: (address: string) => Promise<unknown>, complete: () => Promise<Welcome> = async () => welcome, waitMs = 5000) {
  let steering: Promise<unknown> = Promise.resolve();
  const joined = signInToSlack({ site, clientId: '11111.22222', port, waitMs, complete, openBrowser: (address) => void (steering = steps(address)) });
  const result = await joined.catch((error: Error) => error);
  return { result, seen: await steering };
}
const approve = async (address: string) => text(fetch(`${linkIn(await text(fetch(address)))}&test_user=UNOA`));

describe('Feature: joining with one button', () => {
  it('Given a newcomer, When she presses the button and approves, Then she is told what is left to do', async () => {
    const { result, seen } = await join(approve);
    expect(result).toEqual(welcome);
    expect(seen).toContain('<title>ברוכה הבאה</title>');
    expect(seen).toContain('תוסיפי לצוות את <bdi>נועה &#60;b&#62;</bdi>');
    expect(seen).not.toContain('<b>');
  });

  it.each([
    [{ ...welcome, isInChannel: true }, 'את כבר בצוות של'],
    [{ ...welcome, projectName: null }, 'נשאר לחבר את השיחות שלך'],
  ])('Given her situation (%#), When she is connected, Then the page fits it', async (situation, sentence) => {
    expect((await join(approve, async () => situation)).seen).toContain(sentence);
  });

  it('Given the join page, When it opens, Then it asks for nothing to be typed and carries no secret', async () => {
    let page = '';
    await join(async (address) => {
      page = await text(fetch(address));
      return approve(address);
    });
    expect(page).toContain('התחברות ל-Slack');
    expect(page).not.toMatch(/<input|<form|<script/);
    expect(new URL(linkIn(page)).searchParams.has('client_secret')).toBe(false);
  });

  it('Given a forged return, When its state is wrong, Then it is ignored and the real approval still works', async () => {
    const statuses: number[] = [];
    const { result } = await join(async (address) => {
      statuses.push((await fetch(`${address}slack?code=forged&state=wrong`)).status, (await fetch(`${address}other`)).status);
      return approve(address);
    });
    expect(statuses).toEqual([404, 404]);
    expect(result).toEqual(welcome);
  });

  it('Given she declines, Then nothing is exchanged and she sees how to try again', async () => {
    const { result, seen } = await join(async (address) => {
      const state = new URL(linkIn(await text(fetch(address)))).searchParams.get('state')!;
      return text(fetch(`${address}slack?error=access_denied&state=${state}`));
    });
    expect(result).toBeInstanceOf(UserError);
    expect(seen).toContain('החיבור לא אושר');
    expect(slack.calls).toEqual([]);
  });

  it('Given a problem after approval, Then the page and Claude both say so', async () => {
    const { result, seen } = await join(approve, async () => Promise.reject(new UserError('boom')));
    expect(result).toMatchObject({ message: 'boom' });
    expect(seen).toContain('החיבור לא הושלם');
  });

  it('Given nobody approves, When the time is over, Then joining ends', async () => {
    expect((await join(async () => null, undefined, 50)).result).toMatchObject({ message: expect.stringContaining('in time') });
  });

  it('Given a join page that is already open, When joining again, Then it is explained', async () => {
    const first = signInToSlack({ site, clientId: '11111.22222', port, waitMs: 300, complete: async () => welcome, openBrowser: () => {} }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await join(async () => null)).result).toMatchObject({ message: expect.stringContaining('already open') });
    await first;
  });
});

describe('Feature: staying connected', () => {
  async function connected(seconds = 43_200, folder = temporaryFolder()) {
    const local = new FileStore(folder);
    const session = new SlackSession({ local, vault, site, workspace: 'T1' });
    const granted = slack.issueTokens('ULEA');
    await session.save({ clientId: '1.2', accessToken: granted.access_token, refreshToken: granted.refresh_token, expiresAt: Date.now() + seconds * 1000 , scopes: []});
    return { session, granted, local, folder };
  }
  const renewals = () => slack.callsTo('oauth.v2.access');

  it('Given a valid connection, When asked for it, Then Slack is not contacted', async () => {
    const { session, granted } = await connected();
    expect(await session.token()).toBe(granted.access_token);
    expect(slack.calls).toEqual([]);
  });

  it('Given a connection about to end, When several programs need it at once, Then it is renewed exactly once', async () => {
    const { session, folder } = await connected(60);
    const others = [1, 2].map(() => new SlackSession({ local: new FileStore(folder), vault, site, workspace: 'T1' }));
    const tokens = await Promise.all([session, ...others].map((s) => s.token()));
    expect(new Set(tokens).size).toBe(1);
    expect(slack.tokens.get(tokens[0]!)).toBe('ULEA');
    expect(renewals()).toHaveLength(1);
    expect(renewals()[0]!.params).toMatchObject({ client_id: '1.2', grant_type: 'refresh_token' });
  });

  it('Given a token that Slack rejected, When asked again, Then it is replaced, but only if nobody replaced it already', async () => {
    const { session, granted } = await connected();
    const renewed = await session.token(granted.access_token);
    expect(renewed).not.toBe(granted.access_token);
    expect(await session.token(granted.access_token)).toBe(renewed);
    expect(renewals()).toHaveLength(1);
  });

  it('Given a connection unused for too long, When it is needed, Then the person is asked to join again', async () => {
    const { session } = await connected(-1);
    slack.refuseNext.set('oauth.v2.access', 'invalid_refresh_token');
    await expect(session.token()).rejects.toThrow('Run the team-sync setup again');
  });

  it('Given the saved record, Then the tokens are not readable in it, and forgetting removes it', async () => {
    const { session, granted, local } = await connected();
    expect(JSON.stringify(local.read('connections/T1'))).not.toContain(granted.access_token);
    session.forget();
    expect(local.read('connections/T1')).toBeNull();
    await expect(session.token()).rejects.toThrow('not connected');
  });
});
