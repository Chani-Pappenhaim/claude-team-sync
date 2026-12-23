import { escape, page } from '../adapters/join-pages.ts';
import type { Project, Settings } from '../app/ports.ts';
import type { Member, Person } from '../core/team.ts';

/** Every address starts with the panel's private key. */
export interface Links {
  base: string;
}

const inProject = ({ base }: Links, { id }: Project, action = '') => `${base}/project/${encodeURIComponent(id)}${action && `/${action}`}`;
const form = (action: string, content: string) => `<form method="post" action="${escape(action)}">${content}</form>`;
const back = ({ base }: Links) => `<p class="soft"><a class="quiet" href="${base}/">חזרה לפרויקטים שלי</a></p>`;
const note = (text: string | null) => (text ? `<p class="note" role="status">${escape(text)}</p>` : '');
const name = (text: string) => `<bdi>${escape(text)}</bdi>`;

const people = (list: Person[], type: 'checkbox' | 'radio') => `<fieldset class="people">${list
  .map((p) => `<label><input type="${type}" name="person" value="${escape(p.id)}"${type === 'radio' ? ' required' : ''}> <span>${name(p.name)}</span></label>`)
  .join('')}</fieldset>`;

export const startPage = ({ base }: Links, isUpdate: boolean) => page(isUpdate ? 'יש גרסה חדשה' : 'הצטרפות לצוות', `
  <p>${isUpdate ? 'לחיצה אחת מעדכנת את תיאום הצוות בקלוד.' : 'לחיצה אחת מתקינה את תיאום הצוות בקלוד ומחברת אותך ל-Slack.'}</p>
  ${form(`${base}/join`, `<button class="button">${isUpdate ? 'עדכון' : 'הצטרפות'}</button>`)}
  <p class="soft">זה לוקח בערך חצי דקה. ההודעות נשלחות בשמך. שיחות אישיות ב-Slack לא נשמרות ולא מוצגות לקלוד.</p>`);

/** Moves on to Slack by itself, with a button in case the browser does not. */
export const toSlackPage = (address: string) => page('עוברים ל-Slack', `
  <p>עוד רגע ייפתח דף האישור של Slack. לוחצים שם <bdi>Allow</bdi> וחוזרים לכאן לבד.</p>
  <a class="button" href="${escape(address)}">מעבר ל-Slack</a>`, undefined, `<meta http-equiv="refresh" content="1;url=${escape(address)}">`);

export interface ProjectState {
  project: Project;
  isInTeam: boolean;
}

export function homePage(links: Links, settings: Settings, projects: ProjectState[], message: string | null): string {
  const row = ({ project, isInTeam }: ProjectState) => `<li><div class="row"><strong>${name(project.name)}</strong>${
    isInTeam ? `<a class="quiet" href="${inProject(links, project)}">הצוות</a>` : ''}</div>${
    isInTeam ? '' : `<div class="actions"><a class="quiet" href="${inProject(links, project, 'ask')}">בקשה להצטרף</a>${
      form(inProject(links, project, 'open'), '<button class="quiet">פתיחת צוות חדש</button>')}</div>`}</li>`;
  const list = projects.length > 0
    ? `<ul class="rows">${projects.map(row).join('')}</ul>`
    : '<p>עוד אין כאן פרויקטים. אחרי שתפתחי בקלוד קוד פרויקט שמחובר ל-Git, הוא יופיע כאן.</p>';
  return page('הפרויקטים שלי', `${note(message)}
  <p>שלום ${name(settings.name)}, את מחוברת לסביבת העבודה ${name(settings.workspaceName)}.</p>
  ${list}
  <details class="soft"><summary>התנתקות</summary><p>קלוד יפסיק לקבל הודעות מהצוות במחשב הזה.</p>${form(`${links.base}/leave`, '<button class="quiet">להתנתק</button>')}</details>`);
}

export function askPage(links: Links, project: Project, list: Person[]): string {
  return page('בקשה להצטרף', `<p>מי ראש הצוות של ${name(project.name)}? תישלח אליה הודעה ב-Slack עם בקשה לצרף אותך.</p>
  ${list.length > 0 ? form(inProject(links, project, 'ask'), `${people(list, 'radio')}<button class="button">שליחת בקשה</button>`) : '<p>אין עוד בנות בסביבת העבודה הזאת.</p>'}${back(links)}`);
}

export interface TeamState {
  project: Project;
  members: Member[];
  user: string;
  opener: string;
}

export function teamPage(links: Links, { project, members, user, opener }: TeamState, message: string | null): string {
  const isLead = members.some((m) => m.id === user && m.isLead);
  const hidden = (m: Member) => `<input type="hidden" name="person" value="${escape(m.id)}">`;
  const manage = (m: Member) => {
    if (!isLead || m.id === user || m.id === opener) return '';
    const role = user === opener
      ? form(inProject(links, project, 'role'), `${hidden(m)}<input type="hidden" name="lead" value="${m.isLead ? 'no' : 'yes'}"><button class="quiet">${m.isLead ? 'ביטול ראש צוות' : 'מינוי לראש צוות'}</button>`)
      : '';
    return `<details><summary>ניהול</summary><div class="actions">${role}${form(inProject(links, project, 'remove'), `${hidden(m)}<button class="quiet">הסרה מהצוות</button>`)}</div></details>`;
  };
  const row = (m: Member) => `<li><div class="row"><strong>${name(m.name)}</strong><span>${m.isLead ? 'ראש צוות' : ''}</span></div>${manage(m)}</li>`;
  return page(`הצוות של ${escape(project.name)}`, `${note(message)}<ul class="rows">${members.map(row).join('')}</ul>
  ${isLead ? `<a class="button" href="${inProject(links, project, 'add')}">צירוף בנות</a>` : '<p>רק ראש צוות יכולה לצרף בנות.</p>'}
  <p class="soft">כדי לכתוב לצוות, פותחים שיחה חדשה בקלוד קוד בפרויקט הזה ומבקשים, למשל: "תעדכני את כולן שסיימתי".</p>${back(links)}`);
}

export function addPage(links: Links, project: Project, list: Person[]): string {
  return page('צירוף בנות', `<p>את מי לצרף ל-${name(project.name)}?</p>
  ${list.length > 0 ? form(inProject(links, project, 'add'), `${people(list, 'checkbox')}<button class="button">צירוף</button>`) : '<p>כל מי שבסביבת העבודה כבר בצוות. את מי שחסרה מזמינים קודם ל-Slack.</p>'}
  <p class="soft"><a class="quiet" href="${inProject(links, project)}">חזרה לצוות</a></p>`);
}

export const byePage = ({ base }: Links) => page('התנתקת', `<p>החיבור ל-Slack נמחק מהמחשב הזה.</p>${form(`${base}/join`, '<button class="quiet">חיבור מחדש</button>')}`);

export const errorPage = ({ base }: Links, text: string) => page('משהו לא הסתדר', `<p class="note">${escape(text)}</p><a class="button" href="${base}/">ניסיון נוסף</a>`);
