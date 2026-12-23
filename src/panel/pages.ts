import { escape, page } from '../adapters/join-pages.ts';
import type { ConversationLinks } from '../app/links.ts';
import type { Project, Settings } from '../app/ports.ts';
import type { Member, Person } from '../core/team.ts';
import type { ConversationGroup } from './conversations.ts';

/** Every address starts with the panel's private key. */
export interface Links {
  base: string;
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

export const startPage = ({ base }: Links, isUpdate: boolean) => page(isUpdate ? 'יש גרסה חדשה' : 'הצטרפות לצוות', `
  <p>${isUpdate ? 'לחיצה אחת מעדכנת את תיאום הצוות בקלוד.' : 'לחיצה אחת מתקינה את תיאום הצוות בקלוד ומחברת אותך ל-Slack.'}</p>
  ${form(`${base}/join`, `<button class="button">${isUpdate ? 'עדכון' : 'הצטרפות'}</button>`)}
  <p class="soft">זה לוקח בערך חצי דקה. ההודעות נשלחות בשמך. התוסף קורא רק ערוצים שהוא פתח, ואין לו גישה לשיחות הפרטיות שלך ב-Slack.</p>`);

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
  projects: ProjectState[];
  message: string | null;
  /** An earlier version was allowed to read more of Slack than is needed now. */
  isOverPermitted: boolean;
}

export function homePage(links: Links, { settings, projects, message, isOverPermitted }: HomeState): string {
  const row = (state: ProjectState) => `<li><strong>${name(state.project.name)}</strong><p class="soft">${connected(state)}</p>
    <div class="actions"><a class="quiet" href="${inProject(links, state.project, 'connect')}">חיבור שיחות</a><a class="quiet" href="${inProject(links, state.project)}">הצוות</a></div></li>`;
  const list = projects.length > 0
    ? `<ul class="rows">${projects.map(row).join('')}</ul>`
    : '<p>עוד אין לך פרויקט משותף. פותחים פרויקט חדש, או מבקשות להצטרף לפרויקט שחברה פתחה.</p>';
  return page('הפרויקטים המשותפים', `${note(message)}
  <p>שלום ${name(settings.name)}, את מחוברת לסביבת העבודה ${name(settings.workspaceName)}.</p>
  ${isOverPermitted ? `<div class="note"><p>התוסף כבר לא צריך גישה לשיחות הפרטיות שלך ב-Slack. אישור מחדש מבטל את הגישה הזאת.</p>${form(`${links.base}/reconnect`, '<button class="quiet">אישור מחדש</button>')}</div>` : ''}
  ${list}
  <details class="group"${projects.length === 0 ? ' open' : ''}><summary>פתיחת פרויקט חדש</summary>${form(`${links.base}/open`, `${projectName('שם הפרויקט, כמו שכולן יראו אותו')}<button class="button">פתיחת הפרויקט</button>`)}
  <p class="soft">פותחים פעם אחת לכל פרויקט. מי שפותחת היא ראש הצוות.</p></details>
  <p class="group"><a class="quiet" href="${links.base}/ask">בקשה להצטרף לפרויקט קיים</a></p>
  <details class="soft"><summary>התנתקות</summary><p>קלוד יפסיק לקבל הודעות מהצוות במחשב הזה.</p>${form(`${links.base}/leave`, '<button class="quiet">להתנתק</button>')}</details>`);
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

export const byePage = ({ base }: Links) => page('התנתקת', `<p>החיבור ל-Slack נמחק מהמחשב הזה.</p>${form(`${base}/join`, '<button class="quiet">חיבור מחדש</button>')}`);

export const errorPage = ({ base }: Links, text: string) => page('משהו לא הסתדר', `<p class="note">${escape(text)}</p><a class="button" href="${base}/">ניסיון נוסף</a>`);
