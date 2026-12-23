import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Project, Settings } from '../../src/app/ports.ts';
import { Panel } from '../../src/panel/server.ts';
import { FakeSlack } from '../support/fake-slack.ts';
import { computerOf, project, startTeam, type Computer, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
let panel: Panel;
let address = '';
let settings: Settings | null;
let isInstalled = true;
let installs = 0;
let stops = 0;
let problem: Error | null = null;
const other: Project = { id: 'github.com/team/other', name: 'other' };

/** Opens the window on one person's computer. */
async function open(computer: Computer) {
  const probe = new FakeSlack();
  await probe.start();
  const { port } = probe;
  await probe.stop();
  settings = computer.settings;
  isInstalled = true;
  installs = 0;
  problem = null;
  stops = 0;
  panel = new Panel({
    site: team.site,
    installer: { isInstalled: async () => isInstalled, install: async () => {
      if (problem) throw problem;
      installs += 1;
      isInstalled = true;
    } },
    projects: async () => [project, other],
    settings: () => settings,
    remember: async () => (settings = computer.settings),
    leave: async () => void (settings = null),
    stop: () => void (stops += 1),
    chat: () => computer.chat,
    roster: (_, on) => computerOf(team.site, computer.user, on, computer.folder).roster,
  });
  address = await panel.listen(port);
}

beforeEach(async () => void (team = await startTeam()));
afterEach(async () => {
  panel.close();
  await team.slack.stop();
});

const at = (path = '') => new URL(path, address).href;
const see = async (path = '') => (await fetch(at(path))).text();
/** Presses a button the way a browser does: the origin it sends depends on the policy of the page. */
const press = async (path: string, form: [string, string][] = []) => {
  const policy = (await fetch(address)).headers.get('referrer-policy');
  const origin = policy === 'no-referrer' ? 'null' : new URL(address).origin;
  return (await fetch(at(path), { method: 'POST', body: new URLSearchParams(form), headers: { origin } })).text();
};
const inProject = (action = '', on = project) => `project/${encodeURIComponent(on.id)}${action && `/${action}`}`;

describe('Feature: joining from the window', () => {
  it('Given a new computer, When she presses once and approves in Slack, Then she is installed, connected and sees her projects', async () => {
    await open(team.rachel);
    [settings, isInstalled] = [null, false];
    expect(await see()).toContain('<button class="button">הצטרפות</button>');
    const next = await press('join');
    expect(installs).toBe(1);
    const slackPage = /class="button" href="([^"]+)"/.exec(next)![1]!.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));
    expect(next).toContain('http-equiv="refresh"');
    const arrived = await (await fetch(`${slackPage}&test_user=URACHEL`)).text();
    expect(arrived).toContain('ההצטרפות הושלמה');
    expect(arrived).toContain('<bdi>app</bdi>');
    expect(await see()).not.toContain('ההצטרפות הושלמה');
  });

  it('Given the page after a button, When she reloads it, Then she is back at the start', async () => {
    await open(team.rachel);
    [settings, isInstalled] = [null, false];
    expect(await see('join')).toContain('<button class="button">הצטרפות</button>');
    expect(installs).toBe(0);
  });

  it('Given an older version, When she presses, Then it is updated without connecting again', async () => {
    await open(team.rachel);
    isInstalled = false;
    expect(await see()).toContain('יש גרסה חדשה');
    expect(await press('join')).toContain('העדכון הושלם');
    expect(installs).toBe(1);
  });

  it('Given Claude Code is missing or Slack is declined, Then the window explains it and offers another try', async () => {
    await open(team.rachel);
    [settings, isInstalled] = [null, false];
    const { UserError } = await import('../../src/core/errors.ts');
    problem = new UserError('CLAUDE_MISSING');
    expect(await press('join')).toContain('לא מצאתי את קלוד קוד');
    problem = null;
    const state = /state=([\w-]+)/.exec(await press('join'))![1]!;
    expect(await (await fetch(new URL(`/slack?error=access_denied&state=${state}`, address))).text()).toContain('החיבור לא אושר');
    expect(settings).toBeNull();
  });

  it('Given she leaves, Then the window says so and offers to connect again', async () => {
    await open(team.rachel);
    expect(await press('leave')).toContain('חיבור מחדש');
    expect(settings).toBeNull();
    expect(await see()).toContain('הצטרפות');
  });
});

describe('Feature: managing the team from the window', () => {
  it('Given her projects, When the window opens, Then it shows where she has a team and where she may ask or open one', async () => {
    await open(team.rachel);
    const page = await see();
    expect(page).toContain(`${inProject()}">הצוות</a>`);
    expect(page).toContain(`${inProject('ask', other)}">בקשה להצטרף</a>`);
    expect(page).toContain('פתיחת צוות חדש');
  });

  it('Given a project without a team, When she opens one, Then she leads it', async () => {
    await open(team.rachel);
    const page = await press(inProject('open', other));
    expect(page).toContain('את ראש הצוות');
    expect(page).toContain('צירוף בנות');
  });

  it('Given a newcomer, When she asks to join, Then the chosen person gets a private Slack message', async () => {
    await open(computerOf(team.site, 'UNOA'));
    expect(await see(inProject('ask'))).toContain('value="ULEA" required');
    expect(await press(inProject('ask'), [['person', 'ULEA']])).toContain('הבקשה נשלחה');
    expect(team.slack.direct('UNOA', 'ULEA').messages[0]!.text).toContain('[app]* אשמח להצטרף');
  });

  it('Given the opener, When she adds, promotes and removes, Then the team follows', async () => {
    await open(team.lea);
    const list = await see(inProject('add'));
    expect(list).toContain('value="UNOA"');
    for (const absent of ['ULEA', 'URACHEL', 'UBOT', 'UGONE']) expect(list).not.toContain(`value="${absent}"`);
    expect(await press(inProject('add'), [['person', 'UNOA']])).toContain('נועה');
    expect(await press(inProject('add'))).toContain('לא נבחר אף אחד');
    expect(await press(inProject('role'), [['person', 'URACHEL'], ['lead', 'yes']])).toContain('ביטול ראש צוות');
    expect(await press(inProject('role'), [['person', 'URACHEL'], ['lead', 'no']])).not.toContain('ביטול ראש צוות');
    expect(await press(inProject('remove'), [['person', 'USARA']])).toContain('שרה כבר לא בצוות');
    expect(team.slack.channel.members).toEqual(['ULEA', 'URACHEL', 'UNOA']);
  });

  it('Given a member, When she looks at the team, Then she has no managing buttons, and a direct attempt is refused', async () => {
    await open(team.rachel);
    expect(await see(inProject())).not.toMatch(/ניהול|class="button"/);
    expect(await press(inProject('add'), [['person', 'UNOA']])).toContain('הפעולה לא הושלמה');
    expect(team.slack.channel.members).not.toContain('UNOA');
  });

  it('Given names with markup, When they are shown, Then they stay plain text', async () => {
    team.slack.users.push({ id: 'UEVIL', name: 'evil', profile: { display_name: '<img src=x>' } });
    await open(team.lea);
    expect(await see(inProject('add'))).not.toContain('<img');
  });
});

describe('Feature: replacing an open window', () => {
  it('Given a newer version is being installed, When it asks the old window to end, Then only a request with the private address works', async () => {
    await open(team.lea);
    await fetch(new URL('/guess/stop', address), { method: 'POST' });
    await see('stop');
    expect(stops).toBe(0);
    await press('stop');
    expect(stops).toBe(1);
  });
});

describe('Feature: only the person herself can use the window', () => {
  it('Given another site or program, When it guesses addresses or presses buttons, Then nothing happens', async () => {
    await open(team.lea);
    const { origin } = new URL(address);
    const remove = { method: 'POST', body: new URLSearchParams([['person', 'USARA']]) };
    const statuses = await Promise.all([
      fetch(origin), fetch(`${origin}/guess/`), fetch(`${origin}/slack?code=x&state=y`), fetch(`${origin}/guess/${inProject('remove')}`, remove),
      fetch(at(inProject('remove')), { ...remove, headers: { origin: 'https://evil.example' } }), fetch(at(inProject('remove')), { ...remove, headers: { origin: 'null' } }), fetch(at('unknown')), fetch(at(inProject('unknown')), remove),
    ].map(async (r) => (await r).status));
    expect(statuses).toEqual(Array(8).fill(404));
    expect(team.slack.channel.members).toContain('USARA');
  });

  it('Given a page, Then it allows no scripts, and its address is not passed on to Slack', async () => {
    await open(team.lea);
    const { headers } = await fetch(address);
    expect(headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(headers.get('referrer-policy')).toBe('same-origin');
  });
});
