import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConversationLinks, NOTHING } from '../../src/app/links.ts';
import type { Settings } from '../../src/app/ports.ts';
import { projectsIn } from '../../src/core/channel.ts';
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
let leaves = 0;
let problem: Error | null = null;
const [site, notes] = ['C:\\work\\my-site', 'C:\\work\\notes'];
const conversations = [
  { claudeProject: { id: 'chan_1', name: 'חנות <פרחים>' }, folder: null, conversations: [{ id: 'p1', title: 'עיצוב', usedAt: 4 }, { id: 'p2', title: '', usedAt: Date.UTC(2026, 10, 5, 12) }] },
  { claudeProject: null, folder: site, conversations: [{ id: 's1', title: 'מסך <כניסה>', usedAt: 3 }, { id: 's2', title: 'טפסים', usedAt: 2 }] },
  { claudeProject: null, folder: notes, conversations: [{ id: 's3', title: 'רשימות', usedAt: 1 }] },
  { claudeProject: null, folder: null, conversations: Array.from({ length: 40 }, (_, at) => ({ id: `loose${at}`, title: `שאלה ${at}`, usedAt: 0 })) },
];
let links: ConversationLinks;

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
  leaves = 0;
  links = new ConversationLinks(computer.local, 'T1', (id) => (id.startsWith('p') ? 'chan_1' : null));
  panel = new Panel({
    site: team.site,
    installer: { isInstalled: async () => isInstalled, install: async () => {
      if (problem) throw problem;
      installs += 1;
      isInstalled = true;
    } },
    conversations: async () => conversations,
    links: () => links,
    settings: () => settings,
    remember: async () => (settings = computer.settings),
    leave: async () => void (settings = null, leaves += 1),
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
const inProject = (action = '', on = project) => `project/${on.id}${action && `/${action}`}`;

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

  it('Given an approval from an earlier version, When she approves again, Then the earlier one ends first and only channels are asked for', async () => {
    await open(team.rachel);
    expect(await see()).not.toContain('אישור מחדש');
    const { permissions: _, ...early } = team.rachel.settings;
    for (const saved of [early, { ...early, permissions: { asked: ['groups:read', 'im:history'], given: [] } }]) {
      settings = saved;
      expect(await see()).toContain('אישור מחדש');
    }
    const next = await press('reconnect');
    expect([leaves, installs]).toEqual([1, 0]);
    const link = /class="button" href="([^"]+)"/.exec(next)![1]!.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));
    expect(new URL(link).searchParams.get('user_scope')).toBe('chat:write,groups:read,groups:write,groups:history,users:read');
    expect(await see('reconnect')).toContain('הצטרפות');
  });

  it('Given she leaves, Then the window says so and offers to connect again', async () => {
    await open(team.rachel);
    expect(await press('leave')).toContain('חיבור מחדש');
    expect(settings).toBeNull();
    expect(await see()).toContain('הצטרפות');
  });
});

describe('Feature: managing the team from the window', () => {
  it('Given her shared projects, When the window opens, Then it shows them and how to open or join another', async () => {
    await open(team.rachel);
    const page = await see();
    expect(page).toContain(`${inProject()}">הצוות</a>`);
    expect(page).toContain('עוד לא חיברת שיחות');
    for (const way of ['פתיחת פרויקט חדש', 'בקשה להצטרף לפרויקט קיים']) expect(page).toContain(way);
    await open(computerOf(team.site, 'UNOA'));
    expect(await see()).toContain('עוד אין לך פרויקט משותף');
  });

  it('Given a new idea, When she opens a project by name, Then she leads it and is asked for her conversations', async () => {
    await open(team.rachel);
    const page = await press('open', [['name', 'אתר המאפייה']]);
    expect(page).toContain('הפרויקט נפתח ואת ראש הצוות');
    expect(page).toContain('שייכות לפרויקט <bdi>אתר המאפייה</bdi>');
    expect(projectsIn(await team.rachel.chat.myChannels()).map((p) => p.name)).toEqual(['אתר המאפייה', 'app']);
    expect(team.slack.conversations.at(-1)!.name).toBe('team-אתר-המאפייה');
    expect(await press('open', [['name', 'app']])).toContain('כבר יש לך פרויקט בשם הזה');
    expect(await press('open', [['name', '  ']])).toContain('צריך לכתוב שם');
  });

  it('Given a newcomer, When she asks to join, Then the chosen person is asked in a private channel', async () => {
    await open(computerOf(team.site, 'UNOA'));
    expect(await see('ask')).toContain('value="ULEA" required');
    expect(await press('ask', [['name', 'app'], ['person', 'ULEA']])).toContain('הבקשה נשלחה');
    expect(await press('ask', [['name', 'app'], ['person', 'ULEA']])).toContain('הבקשה נשלחה');
    const { messages, name } = team.slack.room('UNOA', 'ULEA');
    expect([name, messages.length]).toEqual(['team-request-lea-noa', 2]);
    expect(messages[0]!.text).toContain('[app]* אשמח להצטרף');
    expect(await see(inProject())).toContain('את לא בצוות של הפרויקט הזה');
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

  it('Given a team, When the lead marks several members, Then they are removed together', async () => {
    await open(team.lea);
    expect(await see(inProject())).toContain('>עריכה</a>');
    const list = await see(inProject('edit'));
    expect(list).toContain('<legend>מסמנים את מי להסיר</legend>');
    for (const id of ['URACHEL', 'USARA']) expect(list).toContain(`type="checkbox" name="person" value="${id}"`);
    expect(list).not.toContain('value="ULEA"');
    expect(list).toMatch(/form="role-USARA">מינוי לראש צוות[\s\S]*<\/fieldset>[\s\S]*<\/form><form method="post" id="role-URACHEL"/);
    expect(await press(inProject('remove'))).toContain('לא נבחר אף אחד');
    expect(await press(inProject('remove'), [['person', 'URACHEL'], ['person', 'USARA']])).toContain('רחל ושרה כבר לא בצוות.');
    expect(team.slack.channel.members).toEqual(['ULEA']);
    expect(await see(inProject())).not.toContain('>עריכה</a>');
    expect(await see(inProject('edit'))).not.toContain('הסרת המסומנות');
  });

  it('Given a lead who did not open the project, When she edits, Then she can remove but not change roles', async () => {
    await team.lea.roster.setLead('רחל', true);
    await open(team.rachel);
    const list = await see(inProject('edit'));
    expect(list).toContain('value="USARA"');
    expect(list).not.toMatch(/role-|value="ULEA"/);
  });

  it('Given Slack refuses one of them, When several are removed, Then the others are removed and she is told', async () => {
    await open(team.lea);
    team.slack.refuseNext.set('conversations.kick', 'cant_kick_from_channel');
    const page = await press(inProject('remove'), [['person', 'URACHEL'], ['person', 'USARA']]);
    expect(page).toContain('שרה כבר לא בצוות. רחל לא הוסרה. Slack לא מאפשר');
    expect(team.slack.channel.members).toEqual(['ULEA', 'URACHEL']);
  });

  it('Given a member, When she looks at the team, Then she has no managing buttons, and a direct attempt is refused', async () => {
    await open(team.rachel);
    expect(await see(inProject())).not.toMatch(/עריכה|class="button"/);
    expect(await see(inProject('edit'))).not.toMatch(/checkbox|class="button"/);
    expect(await press(inProject('remove'), [['person', 'USARA']])).toContain('שרה לא הוסרה');
    expect(team.slack.channel.members).toContain('USARA');
    expect(await press(inProject('add'), [['person', 'UNOA']])).toContain('הפעולה לא הושלמה');
    expect(team.slack.channel.members).not.toContain('UNOA');
  });

  it('Given names with markup, When they are shown, Then they stay plain text', async () => {
    team.slack.users.push({ id: 'UEVIL', name: 'evil', profile: { display_name: '<img src=x>' } });
    await open(team.lea);
    expect(await see(inProject('add'))).not.toContain('<img');
  });
});

describe('Feature: connecting conversations from the window', () => {
  const offered: [string, string][] = [['offered-folder', site], ['offered-folder', notes], ['offered-conversation', 's1'], ['offered-conversation', 's2'], ['offered-conversation', 's3']];
  const checked = (page: string) => [...page.matchAll(/value="([^"]+)" checked/g)].map((m) => m[1]);

  it('Given her own names for everything, When she chooses several conversations and a whole folder, Then exactly these belong to the project', async () => {
    await open(team.rachel);
    const page = await see(inProject('connect'));
    expect(page).toContain('מסך &#60;כניסה&#62;');
    expect(checked(page)).toEqual([]);
    expect(page).toContain('שיחות בלי תיקייה');
    expect(page).toContain('value="loose39"');
    expect(page.match(/name="chosen-folder"/g)).toHaveLength(2);
    expect(page).toContain('השיחות נשארות פרטיות. רק מה שתבקשי לשלוח יגיע לצוות');
    expect(await press(inProject('connect'), [...offered, ['chosen-conversation', 's1'], ['chosen-conversation', 's2'], ['chosen-folder', notes]])).toContain('הבחירה נשמרה');
    expect(await see()).toContain('מחוברים אצלך: 2 שיחות ותיקייה אחת');
    expect(checked(await see(inProject('connect')))).toEqual(['s1', 's2', notes]);
    expect(links.projectOf({ id: 's1', folder: site })).toEqual(project);
    expect(links.projectOf({ id: 'new', folder: notes })).toEqual(project);
    expect(links.projectOf({ id: 'new', folder: site })).toBeNull();
  });

  it('Given connected conversations, When she unmarks one, Then only that one is disconnected', async () => {
    await open(team.rachel);
    links.choose(project, { ...NOTHING, conversations: ['s1', 's2', 'old'] }, NOTHING);
    await press(inProject('connect'), [...offered, ['chosen-conversation', 's2']]);
    expect(links.chosenFor(project).conversations.sort()).toEqual(['old', 's2']);
  });

  it('Given a project in Claude, When she chooses all of it, Then its future conversations belong too, and she can take it back', async () => {
    await open(team.rachel);
    expect(await see(inProject('connect'))).toMatch(/פרויקט בקלוד: <bdi>חנות &#60;פרחים&#62;<\/bdi>[\s\S]*שיחה בלי שם, 5\.11\.2026/);
    const all: [string, string][] = [...offered, ['offered-claude-project', 'chan_1'], ['offered-conversation', 'p1']];
    team.slack.calls.length = 0;
    await press(inProject('connect'), [...all, ['chosen-claude-project', 'chan_1'], ['chosen-folder', notes], ['chosen-folder', site], ['chosen-conversation', 's3']]);
    expect(JSON.stringify(team.slack.calls)).not.toMatch(/chan_1|פרחים/);
    expect(await see()).toContain('מחוברים אצלך: פרויקט אחד מקלוד, שיחה אחת ו-2 תיקיות');
    expect(checked(await see(inProject('connect')))).toContain('chan_1');
    expect(links.projectOf({ id: 'p-new', folder: 'C:\\elsewhere' })).toEqual(project);
    expect(links.projectOf({ id: 'new', folder: 'C:\\elsewhere' })).toBeNull();
    await press(inProject('connect'), all);
    expect(links.projectOf({ id: 'p-new', folder: 'C:\\elsewhere' })).toBeNull();
  });

  it('Given a conversation of another project, When the list is shown, Then it says where it belongs now', async () => {
    await open(team.rachel);
    links.connect({ id: 'd4', name: 'אחר' }, { id: 's3', folder: notes });
    expect(await see(inProject('connect'))).toContain('(עכשיו ב-<bdi>אחר</bdi>)');
    await press(inProject('connect'), offered);
    expect(links.projectOfConversation('s3')?.name).toBe('אחר');
  });

  it('Given her conversations, When she connects them, Then nothing about them reaches Slack', async () => {
    await open(team.rachel);
    team.slack.calls.length = 0;
    await press(inProject('connect'), [...offered, ['chosen-conversation', 's1'], ['chosen-folder', site]]);
    expect(JSON.stringify(team.slack.calls)).not.toMatch(/my-site|s1|כניסה/);
  });
});

describe('Feature: using the window with a screen reader', () => {
  it('Given lists of choices, Then each list says what is being chosen', async () => {
    await open(team.rachel);
    const legends = async (path: string) => {
      const page = await see(path);
      expect(page.match(/<fieldset/g)!.length).toBe(page.match(/<fieldset[^>]*><legend/g)!.length);
      return [...page.matchAll(/<legend[^>]*>(.*?)<\/legend>/g)].map((m) => m[1]);
    };
    expect(await legends('ask')).toEqual(['מי ראש הצוות?']);
    expect(await legends(inProject('add'))).toEqual(['את מי לצרף ל-<bdi>app</bdi>?']);
    expect(await legends(inProject('connect'))).toContain('תיקייה: <bdi>notes</bdi>');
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
