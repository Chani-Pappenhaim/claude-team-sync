import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConversationLinks, NOTHING } from '../../src/app/links.ts';
import type { Settings } from '../../src/app/ports.ts';
import { invitationLink, invitationPath, readInvitation } from '../../src/adapters/invitation.ts';
import { projectsIn } from '../../src/core/channel.ts';
import { Panel } from '../../src/panel/server.ts';
import { FakeSlack } from '../support/fake-slack.ts';
import { computerOf, placed, project, startTeam, type Computer, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
let panel: Panel;
let address = '';
let settings: Settings | null;
/** Workspaces other than the first one. */
let more: Computer[] = [];
let isInstalled = true;
let installs = 0;
let stops = 0;
let joinedWith = '';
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
  const computerIn = ({ workspace }: Settings) => more.find((c) => c.settings.workspace === workspace) ?? computer;
  links = new ConversationLinks(computer.local, (id) => (id.startsWith('p') ? 'chan_1' : null));
  panel = new Panel({
    site: team.site,
    installer: { isInstalled: async () => isInstalled, install: async () => {
      if (problem) throw problem;
      installs += 1;
      isInstalled = true;
    } },
    conversations: async () => conversations,
    links,
    workspaces: () => [...(settings ? [settings] : []), ...more.map((c) => c.settings)],
    remember: async ({ clientId }) => (joinedWith = clientId, settings = computer.settings),
    leave: async (left) => void (left === settings ? (settings = null) : (more = more.filter((c) => c.settings !== left))),
    stop: () => void (stops += 1),
    chat: (inside) => computerIn(inside).chat,
    roster: (inside, on) => {
      const { site, user, folder } = computerIn(inside);
      return computerOf(site, user, on, folder, inside.workspace).roster;
    },
  });
  address = await panel.listen(port);
}

beforeEach(async () => {
  more = [];
  team = await startTeam();
});
afterEach(async () => {
  panel.close();
  await team.slack.stop();
});

const at = (path = '') => new URL(path, address).href;
const see = async (path = '') => (await fetch(at(path))).text();
const inWorkspace = (path: string, workspace = 'T1') => `w/${workspace}/${path}`;
/** Presses a button the way a browser does: the origin it sends depends on the policy of the page. */
const press = async (path: string, form: [string, string][] = []) => {
  const policy = (await fetch(address)).headers.get('referrer-policy');
  const origin = policy === 'no-referrer' ? 'null' : new URL(address).origin;
  return (await fetch(at(path), { method: 'POST', body: new URLSearchParams(form), headers: { origin } })).text();
};
const inProject = (action = '', on = project) => inWorkspace(`project/${on.id}${action && `/${action}`}`);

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
    expect(await press(inWorkspace('leave'))).toContain('חיבור מחדש');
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
    for (const way of ['פרויקט חדש', 'פתיחת הפרויקט', 'בקשה להצטרף לפרויקט קיים']) expect(page).toContain(way);
    // Each project is closed until it is pressed, and its buttons are inside it.
    const [project] = /<details class="project"[\s\S]*?<\/details>/.exec(page)!;
    expect(project).toMatch(/^<details class="project" name="project"><summary>/);
    for (const button of ['חיבור שיחות', 'הצוות']) expect(project.split('</summary>')[1]).toContain(button);
    expect(page.indexOf('התנתקות')).toBeLessThan(page.indexOf(project));
    await open(computerOf(team.site, 'UNOA'));
    expect(await see()).toContain('עוד אין לך פרויקט משותף');
  });

  it('Given a new idea, When she opens a project by name, Then she leads it and is asked for her conversations', async () => {
    await open(team.rachel);
    const page = await press(inWorkspace('open'), [['name', 'אתר המאפייה']]);
    expect(page).toContain('הפרויקט נפתח ואת ראש הצוות');
    expect(page).toContain('שייכות לפרויקט <bdi>אתר המאפייה</bdi>');
    expect(projectsIn(await team.rachel.chat.myChannels()).map((p) => p.name)).toEqual(['אתר המאפייה', 'app']);
    expect(team.slack.conversations.at(-1)!.name).toBe('team-אתר-המאפייה');
    expect(await press(inWorkspace('open'), [['name', 'app']])).toContain('כבר יש לך פרויקט בשם הזה');
    expect(await press(inWorkspace('open'), [['name', '  ']])).toContain('צריך לכתוב שם');
  });

  it('Given a newcomer, When she asks to join, Then the chosen person is asked in a private channel', async () => {
    await open(computerOf(team.site, 'UNOA'));
    expect(await see(inWorkspace('ask'))).toContain('value="ULEA" required');
    expect(await press(inWorkspace('ask'), [['name', 'app'], ['person', 'ULEA']])).toContain('הבקשה נשלחה');
    expect(await press(inWorkspace('ask'), [['name', 'app'], ['person', 'ULEA']])).toContain('הבקשה נשלחה');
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
    expect(links.projectOf({ id: 's1', folder: site })).toEqual(placed);
    expect(links.projectOf({ id: 'new', folder: notes })).toEqual(placed);
    expect(links.projectOf({ id: 'new', folder: site })).toBeNull();
  });

  it('Given connected conversations, When she unmarks one, Then only that one is disconnected', async () => {
    await open(team.rachel);
    links.choose(placed, { ...NOTHING, conversations: ['s1', 's2', 'old'] }, NOTHING);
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
    expect(links.projectOf({ id: 'p-new', folder: 'C:\\elsewhere' })).toEqual(placed);
    expect(links.projectOf({ id: 'new', folder: 'C:\\elsewhere' })).toBeNull();
    await press(inProject('connect'), all);
    expect(links.projectOf({ id: 'p-new', folder: 'C:\\elsewhere' })).toBeNull();
  });

  it('Given a conversation of another project, When the list is shown, Then it says where it belongs now', async () => {
    await open(team.rachel);
    links.connect({ id: 'd4', name: 'אחר', workspace: 'T1' }, { id: 's3', folder: notes });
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
    expect(await legends(inWorkspace('ask'))).toEqual(['מי ראש הצוות?']);
    expect(await legends(inProject('add'))).toEqual(['את מי לצרף ל-<bdi>app</bdi>?']);
    expect(await legends(inProject('connect'))).toContain('תיקייה: <bdi>notes</bdi>');
  });
});

describe('Feature: several Slack workspaces', () => {
  const [shopClient, shop] = ['33333.44444', { id: 'c3'.repeat(12), name: 'חנות' }];
  let second: FakeSlack;
  let there: Computer;
  beforeEach(async () => {
    second = new FakeSlack();
    second.workspace = { id: 'T2', name: 'לקוחות' };
    const secondSite = await second.start();
    there = computerOf(secondSite, 'UNOA', shop, undefined, 'T2');
    Object.assign(there.settings, { clientId: shopClient, workspaceName: 'לקוחות <ב>' });
    await there.roster.open();
    await open(team.rachel);
    more = [there];
  });
  afterEach(() => second.stop());

  it('Given two workspaces, When she moves between the tabs, Then each shows its own projects only', async () => {
    const [here, other] = [await see(), await see(inWorkspace('', 'T2'))];
    for (const page of [here, other]) expect(page.match(/<nav class="tabs"[\s\S]*?<\/nav>/)![0]).toMatch(/הצוות שלנו[\s\S]*לקוחות &#60;ב&#62;[\s\S]*סביבה נוספת/);
    expect(here).toMatch(/w\/T1\/" aria-current="page"/);
    expect(other).toMatch(/w\/T2\/" aria-current="page"/);
    expect([here.includes('<bdi>app</bdi>'), here.includes('<bdi>חנות</bdi>')]).toEqual([true, false]);
    expect([other.includes('<bdi>app</bdi>'), other.includes('<bdi>חנות</bdi>')]).toEqual([false, true]);
  });

  it('Given a conversation, When it is connected in one workspace and then in another, Then it belongs to the last one only', async () => {
    await press(inProject('connect'), [['offered-conversation', 's1'], ['chosen-conversation', 's1']]);
    expect(await see(inWorkspace(`project/${shop.id}/connect`, 'T2'))).toContain('(עכשיו ב-<bdi>app</bdi>)');
    await press(inWorkspace(`project/${shop.id}/connect`, 'T2'), [['offered-conversation', 's1'], ['chosen-conversation', 's1']]);
    expect(links.projectOf({ id: 's1', folder: site })).toEqual({ ...shop, workspace: 'T2' });
    expect(links.chosenFor(project).conversations).toEqual([]);
  });

  it('Given a new project in the second workspace, Then the first Slack hears nothing about it', async () => {
    team.slack.calls.length = 0;
    expect(await press(inWorkspace('open', 'T2'), [['name', 'סודי']])).toContain('הפרויקט נפתח');
    expect(team.slack.calls.filter((c) => c.method !== 'users.conversations')).toEqual([]);
    expect(JSON.stringify(team.slack.calls)).not.toContain('סודי');
    expect(second.callsTo('conversations.create').at(-1)!.params.name).toBe('team-סודי');
  });

  it('Given a chosen channel name, When she opens a project, Then its channel has this name, and a taken one is explained', async () => {
    expect(await press(inWorkspace('open', 'T2'), [['name', 'אתר'], ['channel', 'Home Page']])).toContain('הפרויקט נפתח');
    expect(second.callsTo('conversations.create').at(-1)!.params.name).toBe('home-page');
    expect(await press(inWorkspace('open', 'T2'), [['name', 'עוד'], ['channel', 'home page']])).toContain('כבר יש ב-Slack ערוץ בשם הזה');
    expect(await press(inWorkspace('open', 'T2'), [['name', 'עוד'], ['channel', '!!']])).toContain('צריכות להיות אותיות');
  });

  it('Given one workspace has a problem, Then its tab says so and the others still work', async () => {
    second.refuseNext.set('users.conversations', 'token_revoked');
    second.refuseNext.set('users.conversations', 'is_archived');
    const page = await see(inWorkspace('', 'T2'));
    expect(page).toContain('משהו לא הסתדר');
    expect(page).toContain('w/T1/"');
    expect(page).toContain(`/join/${shopClient}"`);
    expect(await see()).toContain('<bdi>app</bdi>');
  });

  it('Given a connection from before files, When she opens the tab, Then she can allow files there, and only there', async () => {
    there.settings.permissions = { asked: [], given: ['chat:write'] };
    const page = await see(inWorkspace('', 'T2'));
    expect(page).toContain('אישור קבצים');
    expect(page).toContain(`join/${shopClient}"`);
    expect(await see()).not.toContain('אישור קבצים');
  });

  it('Given she leaves one workspace, Then the other stays', async () => {
    expect(await press(inWorkspace('leave', 'T2'))).toContain(`join/${shopClient}`);
    expect(await see()).toContain('<bdi>app</bdi>');
    expect(await see()).not.toContain('לקוחות');
  });

  it('Given the first person of a workspace, When she adds it, Then Slack opens filled in and only a proper id is accepted', async () => {
    const page = await see('add');
    const link = /href="(https:&#47;&#47;|https:\/\/)(api\.slack\.com[^"]+)"/.exec(page)![2]!.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));
    const { oauth_config: wanted } = JSON.parse(new URL(`https://${link}`).searchParams.get('manifest_json')!);
    expect(wanted.scopes.user).toEqual(['chat:write', 'groups:read', 'groups:write', 'groups:history', 'users:read', 'files:read', 'files:write']);
    expect(await press('add', [['client', 'xoxp-secret']])).toContain('זה לא נראה כמו קישור');
    expect(await press('add', [['client', ' 55555.66666 ']])).toContain('client_id=55555.66666');
  });

  it('Given a link that does not open, When a new person pastes it in the window, Then she joins that workspace, and a link of another site is refused', async () => {
    [settings, more] = [null, []];
    expect(await see()).toContain('קיבלת קישור הצטרפות?');
    const link = invitationLink({ clientId: shopClient, workspaceName: 'לקוחות <ב>' });
    expect(await press('add', [['client', ` ${link} `]])).toContain(`client_id=${shopClient}`);
    expect(await press('add', [['client', link.replace('github', 'evil')]])).toContain('זה לא נראה כמו קישור');
  });

  it('Given an invitation link, When she presses it, Then one button joins that workspace', async () => {
    const link = /value="(https[^"]+)"/.exec(await see(inWorkspace('invitation', 'T2')))![1]!.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));
    expect(link).toBe(invitationLink({ clientId: shopClient, workspaceName: 'לקוחות <ב>' }));
    const invited = invitationPath(readInvitation(`team-sync://join/${new URL(link).hash.slice(1)}`)!);
    expect(await see(invited)).toContain('aria-current="page"');
    more = [];
    expect(await see(invited)).toMatch(/<strong><bdi>לקוחות &#60;ב&#62;<\/bdi><\/strong>[\s\S]*>הצטרפות<\/button>/);
    const slackPage = /class="button" href="([^"]+)"/.exec(await press(`join/${shopClient}`))![1]!.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));
    expect(new URL(slackPage).searchParams.get('client_id')).toBe(shopClient);
    expect(await (await fetch(`${slackPage}&test_user=URACHEL`)).text()).toContain('ההצטרפות הושלמה');
    expect(joinedWith).toBe(shopClient);
  });

  it.each(['team-sync://join/1.2/x', 'team-sync://join/11111.22222', 'team-sync://join/11111.22222/a/b', 'team-sync://join/11111.22222/x" --uninstall', 'team-sync://join/11111.22222/%', 'https://join/11111.22222/x', ''])(
    'Given an address that is not an invitation (%s), Then it is refused', (text) => expect(readInvitation(text)).toBeNull(),
  );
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

  it('Given a page, Then it allows no script but the copy button, and its address is not passed on to Slack', async () => {
    await open(team.lea);
    const { headers } = await fetch(address);
    expect(headers.get('content-security-policy')).toMatch(/default-src 'none'.*script-src 'sha256-[^']+';/);
    expect(headers.get('content-security-policy')).not.toContain("script-src 'unsafe");
    expect(headers.get('referrer-policy')).toBe('same-origin');
  });
});
