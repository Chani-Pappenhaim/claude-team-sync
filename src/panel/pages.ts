import { COPY_SCRIPT, escape, page } from '../adapters/join-pages.ts';
import { invitationLink, type Invitation } from '../adapters/invitation.ts';
import { NEW_APP_PAGE } from '../adapters/slack-app.ts';
import type { ConversationLinks } from '../app/links.ts';
import type { Project, Settings } from '../app/ports.ts';
import type { Member, Person } from '../core/team.ts';
import type { ConversationGroup } from './conversations.ts';

/** Every address starts with the panel's private key. */
export interface Links {
  root: string;
  /** The start of the addresses of the workspace that is shown now. */
  base: string;
}

const greeting = (person: string) => `<span>שלום ${name(person)}</span>`;

/** One tab for every connected workspace, and one for adding another. */
function tabs({ root }: Links, workspaces: Settings[], current: string | null): string {
  const tab = (address: string, label: string, isCurrent: boolean) => `<a href="${escape(address)}"${isCurrent ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<nav class="tabs" aria-label="סביבות Slack">${workspaces.map((s) => tab(`${root}/w/${s.workspace}/`, name(s.workspaceName), s.workspace === current)).join('')}${tab(`${root}/add`, '+ סביבה נוספת', current === null)}</nav>`;
}

const inProject = ({ base }: Links, { id }: Project, action = '') => `${base}/project/${encodeURIComponent(id)}${action && `/${action}`}`;
const form = (action: string, content: string) => `<form method="post" action="${escape(action)}">${content}</form>`;
const back = ({ base }: Links) => `<p class="soft"><a class="quiet" href="${base}/">חזרה לפרויקטים</a></p>`;
const note = (text: string | null) => (text ? `<p class="note" role="status">${escape(text)}</p>` : '');
const name = (text: string) => `<bdi>${escape(text)}</bdi>`;

/** The question is read aloud together with the choices. */
const people = (question: string, list: Person[], type: 'checkbox' | 'radio') => `<fieldset class="people"><legend>${question}</legend>${list
  .map((p) => `<label><input type="${type}" name="person" value="${escape(p.id)}"${type === 'radio' ? ' required' : ''}> <span>${name(p.name)}</span></label>`)
  .join('')}</fieldset>`;

/** Joins with a link that was copied from a message, for when the link itself does not open. */
const pasteLink = ({ root }: Links) => form(`${root}/add`, '<label class="field">קיבלת קישור הצטרפות? מדביקים אותו כאן<input name="client" required autocomplete="off" dir="ltr"></label><button class="quiet">הצטרפות עם הקישור</button>');

export const startPage = (links: Links, isUpdate: boolean, problem: string | null = null) => page(isUpdate ? 'יש גרסה חדשה' : 'הצטרפות לצוות', `${note(problem)}
  <p>${isUpdate ? 'לחיצה אחת מעדכנת את תיאום הצוות בקלוד.' : 'לחיצה אחת מתקינה את תיאום הצוות בקלוד ומחברת אותך ל-Slack.'}</p>
  ${form(`${links.root}/join`, `<button class="button">${isUpdate ? 'עדכון' : 'הצטרפות'}</button>`)}
  <p class="soft">זה לוקח בערך חצי דקה. ההודעות נשלחות בשמך. התוסף קורא רק ערוצים שהוא פתח, ולא את השיחות הפרטיות שלך ב-Slack.</p>
  ${isUpdate ? '' : pasteLink(links)}`);

/** What a person sees after pressing an invitation link. */
export const invitePage = ({ root }: Links, { clientId, workspaceName }: Invitation) => page('הצטרפות לצוות', `
  <p>הוזמנת לסביבת Slack: <strong>${name(workspaceName || 'בלי שם')}</strong></p>
  ${form(`${root}/join/${clientId}`, '<button class="button">הצטרפות</button>')}
  <p class="soft">בדף הבא של Slack לוחצים <bdi>Allow</bdi>. מצטרפים רק אם מכירים את מי ששלחה את הקישור.</p>
  <p class="soft"><a class="quiet" href="${root}/">ביטול</a></p>`);

/** Guides the first person of another workspace. */
export const addWorkspacePage = (links: Links, workspaces: Settings[], problem: string | null) => page('סביבת Slack נוספת', `<div class="top">${greeting(workspaces[0]?.name ?? '')}</div>${tabs(links, workspaces, null)}${note(problem)}
  <p>הוזמנת לסביבה שכבר עובדים בה? לוחצים על הקישור שקיבלת. אם הוא לא נפתח, מדביקים אותו כאן.</p>
  ${pasteLink(links)}
  <p>את הראשונה בסביבה? עושים את זה פעם אחת:</p>
  <ol class="steps">
    <li>פותחים את Slack, בוחרים את הסביבה ולוחצים <bdi>Next</bdi> ואז <bdi>Create</bdi>. הכול כבר ממולא.<br><a class="quiet" href="${escape(NEW_APP_PAGE)}" target="_blank" rel="noopener">פתיחת Slack</a></li>
    <li>בדף שנפתח, תחת <bdi>App Credentials</bdi>, מעתיקים את <bdi>Client ID</bdi>.</li>
    <li>${form(`${links.root}/add`, '<label class="field">מדביקים אותו כאן<input name="client" required autocomplete="off" dir="ltr" inputmode="decimal" placeholder="123456789.123456789"></label><button class="button">חיבור</button>')}</li>
  </ol>
  <p class="soft">המזהה הזה אינו סיסמה. את <bdi>Client Secret</bdi> לא מעתיקים ולא שולחים לאף אחת.</p>`);

/** Connections of earlier versions were approved without files. Everything else goes on working. */
const filesNote = ({ root }: Links, { permissions, clientId }: Settings) =>
  ['files:read', 'files:write'].every((p) => permissions?.given.includes(p)) ? '' : `<div class="note"><p>כדי לשלוח ולפתוח קבצים דרך קלוד, מאשרים פעם אחת ב-Slack. שאר הדברים עובדים כרגיל.</p>${form(`${root}/join/${clientId}`, '<button class="quiet">אישור קבצים</button>')}</div>`;

/** The link that lets others join this workspace with one press. */
export const invitationPage = (links: Links, { clientId, workspaceName }: Settings) => page('קישור הצטרפות', `
  <p>שולחים את הקישור לבנות שחברות ב-${name(workspaceName)}. הן לוחצות עליו, ואז "הצטרפות". אם הקישור לא נפתח אצלן, מדביקים אותו בחלון "הצוות שלי".</p>
  <label class="field">הקישור<input id="link" readonly dir="ltr" value="${escape(invitationLink({ clientId, workspaceName }))}"></label>
  <button class="button" id="copy" type="button">העתקת הקישור</button><p class="soft" id="copied" role="status"></p>
  <p class="soft">אחרי שהצטרפו, מצרפים אותן לפרויקט בכפתור "הצוות".</p>${back(links)}${COPY_SCRIPT}`);

/** Moves on to Slack by itself, with a button in case the browser does not. */
export const toSlackPage = (address: string) => page('עוברים ל-Slack', `
  <p>עוד רגע ייפתח דף האישור של Slack. לוחצים שם <bdi>Allow</bdi> וחוזרים לכאן לבד.</p>
  <a class="button" href="${escape(address)}">מעבר ל-Slack</a>`, undefined, `<meta http-equiv="refresh" content="1;url=${escape(address)}">`);

export interface ProjectState {
  project: Project;
  /** How many conversations, whole folders and whole Claude projects of this person are connected. */
  conversations: number;
  folders: number;
  claudeProjects: number;
}

function connected({ conversations, folders, claudeProjects }: ProjectState): string {
  const parts = [
    ...(claudeProjects > 0 ? [claudeProjects === 1 ? 'פרויקט אחד מקלוד' : `${claudeProjects} פרויקטים מקלוד`] : []),
    ...(conversations > 0 ? [conversations === 1 ? 'שיחה אחת' : `${conversations} שיחות`] : []),
    ...(folders > 0 ? [folders === 1 ? 'תיקייה אחת' : `${folders} תיקיות`] : []),
  ];
  if (parts.length === 0) return 'עוד לא חיברת שיחות';
  const last = parts.pop()!;
  return `מחוברים אצלך: ${parts.length > 0 ? `${parts.join(', ')} ו${/^\d/.test(last) ? '-' : ''}` : ''}${last}`;
}

const projectName = (label: string) => `<label class="field">${label}<input name="name" required maxlength="50" autocomplete="off"></label>`;

export interface HomeState {
  settings: Settings;
  workspaces: Settings[];
  projects: ProjectState[];
  message: string | null;
}

export function homePage(links: Links, { settings, workspaces, projects, message }: HomeState): string {
  // Sharing a name lets only one project be open at a time.
  const card = (state: ProjectState) => `<li><details class="project" name="project"><summary><strong>${name(state.project.name)}</strong><small>${connected(state)}</small></summary>
    <div class="actions"><a class="quiet" href="${inProject(links, state.project, 'connect')}">חיבור שיחות</a><a class="quiet" href="${inProject(links, state.project)}">הצוות</a></div></details></li>`;
  const list = projects.length > 0
    ? `<ul class="projects">${projects.map(card).join('')}</ul>`
    : '<p>עוד אין לך פרויקט משותף. פותחים פרויקט חדש, או מבקשות להצטרף לפרויקט שחברה פתחה.</p>';
  return page('הפרויקטים המשותפים', `<div class="top">${greeting(settings.name)}
  <details class="leave"><summary class="quiet">התנתקות</summary><div><p>קלוד יפסיק לקבל במחשב הזה הודעות מ-${name(settings.workspaceName)}.</p>${form(`${links.base}/leave`, '<button class="quiet">להתנתק</button>')}</div></details></div>
  ${tabs(links, workspaces, settings.workspace)}${note(message)}${filesNote(links, settings)}
  <div class="home"><div>${list}</div>
  <aside><h2>פרויקט חדש</h2>${form(`${links.base}/open`, `${projectName('שם הפרויקט, כמו שכולן יראו אותו')}<label class="field">שם הערוץ ב-Slack (לא חובה)<input name="channel" maxlength="70" autocomplete="off"></label><p class="soft">אם משאירים ריק, השם נקבע לפי שם הפרויקט. רווחים הופכים למקפים.</p><button class="button">פתיחת הפרויקט</button>`)}
  <p class="soft">פותחים פעם אחת לכל פרויקט. מי שפותחת היא ראש הצוות.</p>
  <p class="soft"><a href="${links.base}/ask">בקשה להצטרף לפרויקט קיים</a></p>
  <p class="soft"><a href="${links.base}/invitation">קישור הצטרפות לבנות</a></p></aside></div>`);
}

export function askPage(links: Links, list: Person[]): string {
  return page('בקשה להצטרף', `<p>תישלח הודעה ב-Slack לראש הצוות, עם בקשה לצרף אותך.</p>
  ${list.length > 0 ? form(`${links.base}/ask`, `${projectName('לאיזה פרויקט?')}${people('מי ראש הצוות?', list, 'radio')}<button class="button">שליחת בקשה</button>`) : '<p>אין עוד בנות בסביבת העבודה הזאת.</p>'}${back(links)}`);
}

/** Lets the person choose which of her own conversations belong to the project. */
export function connectPage(links: Links, project: Project, groups: ConversationGroup[], chosen: ConversationLinks, message: string | null): string {
  const isOurs = (linked: Project | null) => linked?.id === project.id;
  const elsewhere = (linked: Project | null) => (linked && !isOurs(linked) ? ` <small>(עכשיו ב-${name(linked.name)})</small>` : '');
  const choice = (kind: 'conversation' | 'folder' | 'claude-project', value: string, label: string, linked: Project | null) =>
    `<label${kind === 'conversation' ? '' : ' class="all"'}><input type="checkbox" name="chosen-${kind}" value="${escape(value)}"${isOurs(linked) ? ' checked' : ''}> <span>${label}${elsewhere(linked)}</span></label><input type="hidden" name="offered-${kind}" value="${escape(value)}">`;
  const group = ({ claudeProject, folder, conversations }: ConversationGroup, at: number) => {
    const ofGroup = claudeProject ? chosen.projectOfClaudeProject(claudeProject.id) : folder === null ? null : chosen.projectOfFolder(folder);
    const isOpen = at === 0 || isOurs(ofGroup) || conversations.some((c) => isOurs(chosen.projectOfConversation(c.id)));
    const title = claudeProject
      ? `פרויקט בקלוד: ${name(claudeProject.name || 'בלי שם')}`
      : folder === null ? 'שיחות בלי תיקייה' : `תיקייה: ${name(folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder)}`;
    const count = conversations.length === 0 ? 'השיחות מופיעות בפרויקטים' : conversations.length === 1 ? 'שיחה אחת' : `${conversations.length} שיחות`;
    const all = claudeProject
      ? choice('claude-project', claudeProject.id, 'כל השיחות בפרויקט הזה, גם שיחות חדשות', ofGroup)
      : folder === null ? '' : choice('folder', folder, 'כל השיחות בתיקייה הזאת, גם שיחות חדשות', ofGroup);
    return `<details class="group"${isOpen ? ' open' : ''}><summary><strong>${title}</strong> <small>${count}${folder === null ? '' : ` · ${name(folder)}`}</small></summary><fieldset class="people"><legend class="unseen">${title}</legend>${all}${
      conversations.map((c) => choice('conversation', c.id, c.title ? name(c.title) : `שיחה בלי שם, ${new Date(c.usedAt).toLocaleDateString('he-IL')}`, chosen.projectOfConversation(c.id))).join('')}</fieldset></details>`;
  };
  const list = groups.length > 0
    ? form(inProject(links, project, 'connect'), `${groups.map(group).join('')}<button class="button">שמירה</button>`)
    : '<p>עוד אין שיחות בקלוד קוד במחשב הזה. אחרי שתפתחי שיחה, היא תופיע כאן.</p>';
  return page('חיבור שיחות', `${note(message)}<p>אילו שיחות שלך שייכות לפרויקט ${name(project.name)}? רק בהן יופיעו ההודעות של הצוות.</p>
  <p class="note">השיחות נשארות פרטיות. רק מה שתבקשי לשלוח יגיע לצוות, אחרי שתאשרי את הנוסח ואת הנמענות.</p>
  ${list}<p class="soft">מופיעות שיחות מ-90 הימים האחרונים. גם שמות השיחות, התיקיות והפרויקטים נשארים רק במחשב שלך.</p>
  <p class="soft">פרויקט של קלוד (Projects) מופיע כאן אחרי ששיחה אחת שלו רצה במחשב הזה. שיחות שרצות בענן אי אפשר לחבר.</p>${back(links)}`);
}

export interface TeamState {
  project: Project;
  members: Member[];
  user: string;
  opener: string;
}

/** The members that this person may change: a lead may change anyone except herself and whoever opened the project. */
function editable({ members, user, opener }: TeamState): Member[] {
  return members.some((m) => m.id === user && m.isLead) ? members.filter((m) => m.id !== user && m.id !== opener) : [];
}

export function teamPage(links: Links, state: TeamState, message: string | null): string {
  const { project, members, user } = state;
  const isLead = members.some((m) => m.id === user && m.isLead);
  const edit = editable(state).length > 0 ? `<a class="quiet" href="${inProject(links, project, 'edit')}">עריכה</a>` : '';
  const row = (m: Member) => `<li class="row"><strong>${name(m.name)}</strong><span>${m.isLead ? 'ראש צוות' : ''}</span></li>`;
  return page(`הצוות של ${escape(project.name)}`, `${note(message)}<ul class="rows">${members.map(row).join('')}</ul>
  <div class="actions"><a class="quiet" href="${inProject(links, project, 'connect')}">חיבור השיחות שלי</a>${edit}</div>
  ${isLead ? `<a class="button" href="${inProject(links, project, 'add')}">צירוף בנות</a>` : '<p class="soft">רק ראש צוות יכולה לצרף בנות.</p>'}
  <p class="soft">כדי לכתוב לצוות, מבקשים מקלוד באחת השיחות המחוברות, למשל: "תעדכני את כולן שסיימתי". לפני כל שליחה יופיעו הנוסח והנמענות לאישור שלך.</p>${back(links)}`);
}

/** The same list of the team, opened for changes. */
export function editPage(links: Links, state: TeamState, message: string | null): string {
  const { project, members, user, opener } = state;
  const canChange = editable(state);
  if (canChange.length === 0) return teamPage(links, state, message);
  // A form cannot stand inside another one, so every role button points to a form of its own after the list.
  const roleButton = (m: Member) => (user === opener ? `<button class="quiet" form="role-${escape(m.id)}">${m.isLead ? 'ביטול ראש צוות' : 'מינוי לראש צוות'}<span class="unseen">: ${name(m.name)}</span></button>` : '');
  const row = (m: Member) => `<div class="row"><label><input type="checkbox" name="person" value="${escape(m.id)}"> <span>${name(m.name)}</span></label>${roleButton(m) || (m.isLead ? '<span>ראש צוות</span>' : '')}</div>`;
  const fixed = (m: Member) => `<div class="row"><span>${name(m.name)}${m.id === user ? ' (את)' : ''}</span><span>${m.isLead ? 'ראש צוות' : ''}</span></div>`;
  const roleForm = (m: Member) => `<form method="post" id="role-${escape(m.id)}" action="${escape(inProject(links, project, 'role'))}"><input type="hidden" name="person" value="${escape(m.id)}"><input type="hidden" name="lead" value="${m.isLead ? 'no' : 'yes'}"></form>`;
  return page(`עריכת הצוות של ${escape(project.name)}`, `${note(message)}${form(inProject(links, project, 'remove'), `<fieldset class="people"><legend>מסמנים את מי להסיר</legend>${
    members.map((m) => (canChange.includes(m) ? row(m) : fixed(m))).join('')}</fieldset><button class="button">הסרת המסומנות</button>`)}${user === opener ? canChange.map(roleForm).join('') : ''}
  <p class="soft">מי שתוסר לא תקבל יותר הודעות של הפרויקט. אפשר לצרף אותה שוב בכל זמן.</p>
  <p class="soft"><a class="quiet" href="${inProject(links, project)}">סיום עריכה</a></p>`);
}

export function addPage(links: Links, project: Project, list: Person[]): string {
  return page('צירוף בנות', `${list.length > 0 ? form(inProject(links, project, 'add'), `${people(`את מי לצרף ל-${name(project.name)}?`, list, 'checkbox')}<button class="button">צירוף</button>`) : '<p>כל מי שבסביבת העבודה כבר בצוות. את מי שחסרה מזמינים קודם ל-Slack.</p>'}
  <p class="soft"><a class="quiet" href="${inProject(links, project)}">חזרה לצוות</a></p>`);
}

export const byePage = ({ root }: Links, settings: Settings | null) => page('התנתקת', `<p>${settings ? `החיבור ל-${name(settings.workspaceName)} נמחק מהמחשב הזה.` : 'החלון נסגר.'}</p>${settings ? form(`${root}/join/${settings.clientId}`, '<button class="quiet">חיבור מחדש</button>') : ''}<p class="soft"><a class="quiet" href="${root}/">חזרה לחלון</a></p>`);

/** Keeps the tabs, because the other workspaces may work well. */
export const errorPage = (links: Links, text: string, workspaces: Settings[] = [], current: string | null = null) => {
  const settings = workspaces.find((s) => s.workspace === current);
  return page('משהו לא הסתדר', `${workspaces[0] ? `<div class="top">${greeting(workspaces[0].name)}</div>${tabs(links, workspaces, current)}` : ''}<p class="note">${escape(text)}</p><p><a class="button" href="${links.base}/">ניסיון נוסף</a></p>${settings ? form(`${links.root}/join/${settings.clientId}`, '<button class="quiet">חיבור מחדש ל-Slack</button>') : ''}`);
};
