import { spawn } from "node:child_process";
import path from "node:path";
import { COPY_SCRIPT, ChatError, NEW_APP_PAGE, RETURN_PORT, UserError, addLabel, chosenChannelName, claudeProjectIn, downloads, escape, folderKey, installer, isClientId, leaveSlack, links, local, newProject, openChat, openProject, openRoom, openWindowsBrowser, page, prepareSignIn, projectsIn, recordsFolder, remember, show, site, testBrowser, workspaces } from "./compose-736a78d0.mjs";
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";
// src/adapters/invitation.ts
const PAGE = "https://chani-pappenhaim.github.io/claude-team-sync/";
const MAX_NAME = 80;
const pathOf = ({ clientId, workspaceName }) => `${clientId}/${encodeURIComponent(workspaceName)}`;
/** The link to share. Everything after the # stays in the browser and is not sent to the site. */
const invitationLink = (invitation) => `${PAGE}#${pathOf(invitation)}`;
/** The address of an invitation inside the window. */
const invitationPath = (invitation) => `invite/${pathOf(invitation)}`;
/** Reads what a person pasted: the whole invitation link, or only the client id. */
function readPasted(text) {
	const pasted = text.trim();
	if (isClientId(pasted)) return {
		clientId: pasted,
		workspaceName: ""
	};
	return pasted.startsWith(`${PAGE}#`) ? readInvitation(`team-sync://join/${pasted.slice(53)}`) : null;
}
/** Reads the address that the invitation page opens. Any site can open such an address, so anything unusual is refused. */
function readInvitation(address) {
	const [, clientId, encoded] = /^team-sync:(?:\/\/)?join\/([\d.]+)\/([^/?#\s"]*)\/?$/.exec(address) ?? [];
	if (!clientId || encoded === void 0 || !isClientId(clientId)) return null;
	try {
		return {
			clientId,
			workspaceName: decodeURIComponent(encoded).slice(0, MAX_NAME)
		};
	} catch {
		return null;
	}
}
// src/panel/conversations.ts
const PART_BYTES = 262144;
/** Marks of the lines that may name a conversation. */
const NAMING = /"type":"(?:user|custom-title|ai-title)"/;
const RECENT_MS = 7776e6;
const MAX_TITLE = 80;
/** The Claude app gives a conversation without a folder a technical one of its own. */
const NO_FOLDER = /[\\/]scratch-workspaces[\\/]/;
/** Reads the beginning and the end of a record, which may be very large, or all the lines that may name it. */
function read(file, size, isForName = false) {
	const handle = fs.openSync(file, "r");
	try {
		const part = (from, length) => {
			const buffer = Buffer.alloc(length);
			return buffer.toString("utf8", 0, fs.readSync(handle, buffer, 0, length, from));
		};
		return (isForName || size <= 2 * PART_BYTES ? part(0, size) : `${part(0, PART_BYTES)}\n${part(size - PART_BYTES, PART_BYTES)}`).split("\n").flatMap((line) => {
			if (isForName && !NAMING.test(line)) return [];
			try {
				const value = JSON.parse(line);
				return value && typeof value === "object" ? [value] : [];
			} catch {
				return [];
			}
		});
	} finally {
		fs.closeSync(handle);
	}
}
const textOf = (value) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
/** The first thing the person wrote, without notes that programs added. */
function firstRequest(lines) {
	for (const { type, isMeta, message } of lines) {
		if (type !== "user" || isMeta) continue;
		const content = message?.content;
		const written = (Array.isArray(content) ? content.map((c) => textOf(c?.text)) : [textOf(content)]).find((t) => t && !t.startsWith("<"));
		if (written) return written;
	}
	return "";
}
function titleOf(lines) {
	const last = (type, field) => textOf(lines.findLast((l) => l.type === type)?.[field]);
	return last("custom-title", "customTitle") || last("ai-title", "aiTitle") || firstRequest(lines);
}
/** A conversation may move between folders. Claude Code names the folder of its records after the current one. */
function folderOf(lines, file) {
	const current = path.basename(path.dirname(file)).toLowerCase();
	const visited = lines.map((l) => textOf(l.cwd)).filter(Boolean);
	return visited.find((folder) => folder.replace(/[^a-z0-9]/gi, "-").toLowerCase() === current) ?? visited[0] ?? "";
}
function describe(file, { size, mtimeMs }) {
	const lines = read(file, size);
	const folder = folderOf(lines, file);
	const claudeProject = claudeProjectIn(file);
	const title = titleOf(lines) || titleOf(read(file, size, true));
	if (!folder || !title && !claudeProject) return null;
	return {
		id: path.basename(file, ".jsonl"),
		folder,
		claudeProject,
		usedAt: mtimeMs,
		title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE)}…` : title
	};
}
/** Recent conversations of Claude Code on this computer, Claude projects first. Nothing of them leaves the computer. */
async function knownConversations(root = recordsFolder()) {
	const projects = /* @__PURE__ */ new Map();
	const folders = /* @__PURE__ */ new Map();
	const recent = (fs.existsSync(root) ? fs.globSync("*/*.jsonl", { cwd: root }).map((f) => path.join(root, f)) : []).flatMap((file) => {
		const stats = fs.statSync(file, { throwIfNoEntry: false });
		return stats && Date.now() - stats.mtimeMs < RECENT_MS ? [{
			file,
			stats
		}] : [];
	}).sort((a, b) => b.stats.mtimeMs - a.stats.mtimeMs);
	for (const { file, stats } of recent) {
		let found;
		try {
			found = describe(file, stats);
		} catch {
			continue;
		}
		if (!found) continue;
		const { folder: place, claudeProject, ...conversation } = found;
		const folder = NO_FOLDER.test(place) ? null : place;
		const key = folder && folderKey(folder);
		if (!folders.has(key)) folders.set(key, {
			claudeProject: null,
			folder,
			conversations: []
		});
		if (claudeProject && !projects.has(claudeProject.id)) projects.set(claudeProject.id, {
			claudeProject,
			folder: null,
			conversations: []
		});
		const group = claudeProject ? projects.get(claudeProject.id) : folders.get(key);
		if (claudeProject?.name) projects.get(claudeProject.id).claudeProject.name ||= claudeProject.name;
		group.conversations.push(conversation);
	}
	return [...projects.values(), ...[...folders.values()].filter((f) => f.folder !== null || f.conversations.length > 0)];
}
// src/panel/pages.ts
const greeting = (person) => `<span>שלום ${name(person)}</span>`;
/** One tab for every connected workspace, and one for adding another. */
function tabs({ root }, workspaces, current) {
	const tab = (address, label, isCurrent) => `<a href="${escape(address)}"${isCurrent ? " aria-current=\"page\"" : ""}>${label}</a>`;
	return `<nav class="tabs" aria-label="סביבות Slack">${workspaces.map((s) => tab(`${root}/w/${s.workspace}/`, name(s.workspaceName), s.workspace === current)).join("")}${tab(`${root}/add`, "+ סביבה נוספת", current === null)}</nav>`;
}
const inProject = ({ base }, { id }, action = "") => `${base}/project/${encodeURIComponent(id)}${action && `/${action}`}`;
const form = (action, content) => `<form method="post" action="${escape(action)}">${content}</form>`;
const back = ({ base }) => `<p class="soft"><a class="quiet" href="${base}/">חזרה לפרויקטים</a></p>`;
const note = (text) => text ? `<p class="note" role="status">${escape(text)}</p>` : "";
const name = (text) => `<bdi>${escape(text)}</bdi>`;
/** The question is read aloud together with the choices. */
const people = (question, list, type) => `<fieldset class="people"><legend>${question}</legend>${list.map((p) => `<label><input type="${type}" name="person" value="${escape(p.id)}"${type === "radio" ? " required" : ""}> <span>${name(p.name)}</span></label>`).join("")}</fieldset>`;
/** Joins with a link that was copied from a message, for when the link itself does not open. */
const pasteLink = ({ root }) => form(`${root}/add`, "<label class=\"field\">קיבלת קישור הצטרפות? מדביקים אותו כאן<input name=\"client\" required autocomplete=\"off\" dir=\"ltr\"></label><button class=\"quiet\">הצטרפות עם הקישור</button>");
const startPage = (links, isUpdate, problem = null) => page(isUpdate ? "יש גרסה חדשה" : "הצטרפות לצוות", `${note(problem)}
  <p>${isUpdate ? "לחיצה אחת מעדכנת את תיאום הצוות בקלוד." : "לחיצה אחת מתקינה את תיאום הצוות בקלוד ומחברת אותך ל-Slack."}</p>
  ${form(`${links.root}/join`, `<button class="button">${isUpdate ? "עדכון" : "הצטרפות"}</button>`)}
  <p class="soft">זה לוקח בערך חצי דקה. ההודעות נשלחות בשמך. התוסף קורא רק ערוצים שהוא פתח, ולא את השיחות הפרטיות שלך ב-Slack.</p>
  ${isUpdate ? "" : pasteLink(links)}`);
/** What a person sees after pressing an invitation link. */
const invitePage = ({ root }, { clientId, workspaceName }) => page("הצטרפות לצוות", `
  <p>הוזמנת לסביבת Slack: <strong>${name(workspaceName || "בלי שם")}</strong></p>
  ${form(`${root}/join/${clientId}`, "<button class=\"button\">הצטרפות</button>")}
  <p class="soft">בדף הבא של Slack לוחצים <bdi>Allow</bdi>. מצטרפים רק אם מכירים את מי ששלחה את הקישור.</p>
  <p class="soft"><a class="quiet" href="${root}/">ביטול</a></p>`);
/** Guides the first person of another workspace. */
const addWorkspacePage = (links, workspaces, problem) => page("סביבת Slack נוספת", `<div class="top">${greeting(workspaces[0]?.name ?? "")}</div>${tabs(links, workspaces, null)}${note(problem)}
  <p>הוזמנת לסביבה שכבר עובדים בה? לוחצים על הקישור שקיבלת. אם הוא לא נפתח, מדביקים אותו כאן.</p>
  ${pasteLink(links)}
  <p>את הראשונה בסביבה? עושים את זה פעם אחת:</p>
  <ol class="steps">
    <li>פותחים את Slack, בוחרים את הסביבה ולוחצים <bdi>Next</bdi> ואז <bdi>Create</bdi>. הכול כבר ממולא.<br><a class="quiet" href="${escape(NEW_APP_PAGE)}" target="_blank" rel="noopener">פתיחת Slack</a></li>
    <li>בדף שנפתח, תחת <bdi>App Credentials</bdi>, מעתיקים את <bdi>Client ID</bdi>.</li>
    <li>${form(`${links.root}/add`, "<label class=\"field\">מדביקים אותו כאן<input name=\"client\" required autocomplete=\"off\" dir=\"ltr\" inputmode=\"decimal\" placeholder=\"123456789.123456789\"></label><button class=\"button\">חיבור</button>")}</li>
  </ol>
  <p class="soft">המזהה הזה אינו סיסמה. את <bdi>Client Secret</bdi> לא מעתיקים ולא שולחים לאף אחת.</p>`);
/** Connections of earlier versions were approved without files. Everything else goes on working. */
const filesNote = ({ root }, { permissions, clientId }) => ["files:read", "files:write"].every((p) => permissions?.given.includes(p)) ? "" : `<div class="note"><p>כדי לשלוח ולפתוח קבצים דרך קלוד, מאשרים פעם אחת ב-Slack. שאר הדברים עובדים כרגיל.</p>${form(`${root}/join/${clientId}`, "<button class=\"quiet\">אישור קבצים</button>")}</div>`;
/** The link that lets others join this workspace with one press. */
const invitationPage = (links, { clientId, workspaceName }) => page("קישור הצטרפות", `
  <p>שולחים את הקישור לבנות שחברות ב-${name(workspaceName)}. הן לוחצות עליו, ואז "הצטרפות". אם הקישור לא נפתח אצלן, מדביקים אותו בחלון "הצוות שלי".</p>
  <label class="field">הקישור<input id="link" readonly dir="ltr" value="${escape(invitationLink({
	clientId,
	workspaceName
}))}"></label>
  <button class="button" id="copy" type="button">העתקת הקישור</button><p class="soft" id="copied" role="status"></p>
  <p class="soft">אחרי שהצטרפו, מצרפים אותן לפרויקט בכפתור "הצוות".</p>${back(links)}${COPY_SCRIPT}`);
/** Moves on to Slack by itself, with a button in case the browser does not. */
const toSlackPage = (address) => page("עוברים ל-Slack", `
  <p>עוד רגע ייפתח דף האישור של Slack. לוחצים שם <bdi>Allow</bdi> וחוזרים לכאן לבד.</p>
  <a class="button" href="${escape(address)}">מעבר ל-Slack</a>`, void 0, `<meta http-equiv="refresh" content="1;url=${escape(address)}">`);
function connected({ conversations, folders, claudeProjects }) {
	const parts = [
		...claudeProjects > 0 ? [claudeProjects === 1 ? "פרויקט אחד מקלוד" : `${claudeProjects} פרויקטים מקלוד`] : [],
		...conversations > 0 ? [conversations === 1 ? "שיחה אחת" : `${conversations} שיחות`] : [],
		...folders > 0 ? [folders === 1 ? "תיקייה אחת" : `${folders} תיקיות`] : []
	];
	if (parts.length === 0) return "עוד לא חיברת שיחות";
	const last = parts.pop();
	return `מחוברים אצלך: ${parts.length > 0 ? `${parts.join(", ")} ו${/^\d/.test(last) ? "-" : ""}` : ""}${last}`;
}
const projectName = (label) => `<label class="field">${label}<input name="name" required maxlength="50" autocomplete="off"></label>`;
function homePage(links, { settings, workspaces, projects, message }) {
	const card = (state) => `<li><details class="project" name="project"><summary><strong>${name(state.project.name)}</strong><small>${connected(state)}</small></summary>
    <div class="actions"><a class="quiet" href="${inProject(links, state.project, "connect")}">חיבור שיחות</a><a class="quiet" href="${inProject(links, state.project)}">הצוות</a></div></details></li>`;
	const list = projects.length > 0 ? `<ul class="projects">${projects.map(card).join("")}</ul>` : "<p>עוד אין לך פרויקט משותף. פותחים פרויקט חדש, או מבקשות להצטרף לפרויקט שחברה פתחה.</p>";
	return page("הפרויקטים המשותפים", `<div class="top">${greeting(settings.name)}
  <details class="leave"><summary class="quiet">התנתקות</summary><div><p>קלוד יפסיק לקבל במחשב הזה הודעות מ-${name(settings.workspaceName)}.</p>${form(`${links.base}/leave`, "<button class=\"quiet\">להתנתק</button>")}</div></details></div>
  ${tabs(links, workspaces, settings.workspace)}${note(message)}${filesNote(links, settings)}
  <div class="home"><div>${list}</div>
  <aside><h2>פרויקט חדש</h2>${form(`${links.base}/open`, `${projectName("שם הפרויקט, כמו שכולן יראו אותו")}<label class="field">שם הערוץ ב-Slack (לא חובה)<input name="channel" maxlength="70" autocomplete="off"></label><p class="soft">אם משאירים ריק, השם נקבע לפי שם הפרויקט. רווחים הופכים למקפים.</p><button class="button">פתיחת הפרויקט</button>`)}
  <p class="soft">פותחים פעם אחת לכל פרויקט. מי שפותחת היא ראש הצוות.</p>
  <p class="soft"><a href="${links.base}/ask">בקשה להצטרף לפרויקט קיים</a></p>
  <p class="soft"><a href="${links.base}/invitation">קישור הצטרפות לבנות</a></p></aside></div>`);
}
function askPage(links, list) {
	return page("בקשה להצטרף", `<p>תישלח הודעה ב-Slack לראש הצוות, עם בקשה לצרף אותך.</p>
  ${list.length > 0 ? form(`${links.base}/ask`, `${projectName("לאיזה פרויקט?")}${people("מי ראש הצוות?", list, "radio")}<button class="button">שליחת בקשה</button>`) : "<p>אין עוד בנות בסביבת העבודה הזאת.</p>"}${back(links)}`);
}
/** Lets the person choose which of her own conversations belong to the project. */
function connectPage(links, project, groups, chosen, message) {
	const isOurs = (linked) => linked?.id === project.id;
	const elsewhere = (linked) => linked && !isOurs(linked) ? ` <small>(עכשיו ב-${name(linked.name)})</small>` : "";
	const choice = (kind, value, label, linked) => `<label${kind === "conversation" ? "" : " class=\"all\""}><input type="checkbox" name="chosen-${kind}" value="${escape(value)}"${isOurs(linked) ? " checked" : ""}> <span>${label}${elsewhere(linked)}</span></label><input type="hidden" name="offered-${kind}" value="${escape(value)}">`;
	const group = ({ claudeProject, folder, conversations }, at) => {
		const ofGroup = claudeProject ? chosen.projectOfClaudeProject(claudeProject.id) : folder === null ? null : chosen.projectOfFolder(folder);
		const isOpen = at === 0 || isOurs(ofGroup) || conversations.some((c) => isOurs(chosen.projectOfConversation(c.id)));
		const title = claudeProject ? `פרויקט בקלוד: ${name(claudeProject.name || "בלי שם")}` : folder === null ? "שיחות בלי תיקייה" : `תיקייה: ${name(folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder)}`;
		const count = conversations.length === 0 ? "השיחות מופיעות בפרויקטים" : conversations.length === 1 ? "שיחה אחת" : `${conversations.length} שיחות`;
		const all = claudeProject ? choice("claude-project", claudeProject.id, "כל השיחות בפרויקט הזה, גם שיחות חדשות", ofGroup) : folder === null ? "" : choice("folder", folder, "כל השיחות בתיקייה הזאת, גם שיחות חדשות", ofGroup);
		return `<details class="group"${isOpen ? " open" : ""}><summary><strong>${title}</strong> <small>${count}${folder === null ? "" : ` · ${name(folder)}`}</small></summary><fieldset class="people"><legend class="unseen">${title}</legend>${all}${conversations.map((c) => choice("conversation", c.id, c.title ? name(c.title) : `שיחה בלי שם, ${new Date(c.usedAt).toLocaleDateString("he-IL")}`, chosen.projectOfConversation(c.id))).join("")}</fieldset></details>`;
	};
	const list = groups.length > 0 ? form(inProject(links, project, "connect"), `${groups.map(group).join("")}<button class="button">שמירה</button>`) : "<p>עוד אין שיחות בקלוד קוד במחשב הזה. אחרי שתפתחי שיחה, היא תופיע כאן.</p>";
	return page("חיבור שיחות", `${note(message)}<p>אילו שיחות שלך שייכות לפרויקט ${name(project.name)}? רק בהן יופיעו ההודעות של הצוות.</p>
  <p class="note">השיחות נשארות פרטיות. רק מה שתבקשי לשלוח יגיע לצוות, אחרי שתאשרי את הנוסח ואת הנמענות.</p>
  ${list}<p class="soft">מופיעות שיחות מ-90 הימים האחרונים. גם שמות השיחות, התיקיות והפרויקטים נשארים רק במחשב שלך.</p>
  <p class="soft">פרויקט של קלוד (Projects) מופיע כאן אחרי ששיחה אחת שלו רצה במחשב הזה. שיחות שרצות בענן אי אפשר לחבר.</p>${back(links)}`);
}
/** The members that this person may change: a lead may change anyone except herself and whoever opened the project. */
function editable({ members, user, opener }) {
	return members.some((m) => m.id === user && m.isLead) ? members.filter((m) => m.id !== user && m.id !== opener) : [];
}
function teamPage(links, state, message) {
	const { project, members, user } = state;
	const isLead = members.some((m) => m.id === user && m.isLead);
	const edit = editable(state).length > 0 ? `<a class="quiet" href="${inProject(links, project, "edit")}">עריכה</a>` : "";
	const row = (m) => `<li class="row"><strong>${name(m.name)}</strong><span>${m.isLead ? "ראש צוות" : ""}</span></li>`;
	return page(`הצוות של ${escape(project.name)}`, `${note(message)}<ul class="rows">${members.map(row).join("")}</ul>
  <div class="actions"><a class="quiet" href="${inProject(links, project, "connect")}">חיבור השיחות שלי</a>${edit}</div>
  ${isLead ? `<a class="button" href="${inProject(links, project, "add")}">צירוף בנות</a>` : "<p class=\"soft\">רק ראש צוות יכולה לצרף בנות.</p>"}
  <p class="soft">כדי לכתוב לצוות, מבקשים מקלוד באחת השיחות המחוברות, למשל: "תעדכני את כולן שסיימתי". לפני כל שליחה יופיעו הנוסח והנמענות לאישור שלך.</p>${back(links)}`);
}
/** The same list of the team, opened for changes. */
function editPage(links, state, message) {
	const { project, members, user, opener } = state;
	const canChange = editable(state);
	if (canChange.length === 0) return teamPage(links, state, message);
	const roleButton = (m) => user === opener ? `<button class="quiet" form="role-${escape(m.id)}">${m.isLead ? "ביטול ראש צוות" : "מינוי לראש צוות"}<span class="unseen">: ${name(m.name)}</span></button>` : "";
	const row = (m) => `<div class="row"><label><input type="checkbox" name="person" value="${escape(m.id)}"> <span>${name(m.name)}</span></label>${roleButton(m) || (m.isLead ? "<span>ראש צוות</span>" : "")}</div>`;
	const fixed = (m) => `<div class="row"><span>${name(m.name)}${m.id === user ? " (את)" : ""}</span><span>${m.isLead ? "ראש צוות" : ""}</span></div>`;
	const roleForm = (m) => `<form method="post" id="role-${escape(m.id)}" action="${escape(inProject(links, project, "role"))}"><input type="hidden" name="person" value="${escape(m.id)}"><input type="hidden" name="lead" value="${m.isLead ? "no" : "yes"}"></form>`;
	return page(`עריכת הצוות של ${escape(project.name)}`, `${note(message)}${form(inProject(links, project, "remove"), `<fieldset class="people"><legend>מסמנים את מי להסיר</legend>${members.map((m) => canChange.includes(m) ? row(m) : fixed(m)).join("")}</fieldset><button class="button">הסרת המסומנות</button>`)}${user === opener ? canChange.map(roleForm).join("") : ""}
  <p class="soft">מי שתוסר לא תקבל יותר הודעות של הפרויקט. אפשר לצרף אותה שוב בכל זמן.</p>
  <p class="soft"><a class="quiet" href="${inProject(links, project)}">סיום עריכה</a></p>`);
}
function addPage(links, project, list) {
	return page("צירוף בנות", `${list.length > 0 ? form(inProject(links, project, "add"), `${people(`את מי לצרף ל-${name(project.name)}?`, list, "checkbox")}<button class="button">צירוף</button>`) : "<p>כל מי שבסביבת העבודה כבר בצוות. את מי שחסרה מזמינים קודם ל-Slack.</p>"}
  <p class="soft"><a class="quiet" href="${inProject(links, project)}">חזרה לצוות</a></p>`);
}
const byePage = ({ root }, settings) => page("התנתקת", `<p>${settings ? `החיבור ל-${name(settings.workspaceName)} נמחק מהמחשב הזה.` : "החלון נסגר."}</p>${settings ? form(`${root}/join/${settings.clientId}`, "<button class=\"quiet\">חיבור מחדש</button>") : ""}<p class="soft"><a class="quiet" href="${root}/">חזרה לחלון</a></p>`);
/** Keeps the tabs, because the other workspaces may work well. */
const errorPage = (links, text, workspaces = [], current = null) => {
	const settings = workspaces.find((s) => s.workspace === current);
	return page("משהו לא הסתדר", `${workspaces[0] ? `<div class="top">${greeting(workspaces[0].name)}</div>${tabs(links, workspaces, current)}` : ""}<p class="note">${escape(text)}</p><p><a class="button" href="${links.base}/">ניסיון נוסף</a></p>${settings ? form(`${links.root}/join/${settings.clientId}`, "<button class=\"quiet\">חיבור מחדש ל-Slack</button>") : ""}`);
};
// src/panel/server.ts
const MAX_FORM = 1e5;
/** A private channel between a person who asks to join and the lead. It belongs to no project, so it is never read. */
const REQUESTS = {
	mark: "team-sync request",
	name: "team-request"
};
/** Explains a problem in the language of the window. */
function explain(error) {
	if (error instanceof ChatError) return {
		ratelimited: "Slack ביקש להאט. נסי שוב בעוד דקה.",
		restricted_action: "ההגדרות של סביבת העבודה ב-Slack לא מאפשרות לך לעשות את זה. אפשר לפנות למנהלת שלה.",
		missing_scope: "לאפליקציה ב-Slack חסרה הרשאה.",
		cant_kick_from_channel: "Slack לא מאפשר להסיר אותה מהערוץ.",
		is_archived: "הערוץ של הצוות נסגר ב-Slack."
	}[error.code] ?? `Slack לא אישר את הפעולה (${error.code}).`;
	if (error instanceof UserError && error.message === "PROJECT_MISSING") return "את לא בצוות של הפרויקט הזה, או שהוא נסגר ב-Slack.";
	if (error instanceof UserError && error.message === "PROJECT_EXISTS") return "כבר יש לך פרויקט בשם הזה. אפשר לבחור שם אחר.";
	if (error instanceof UserError && error.message.startsWith("Slack already has a channel")) return "כבר יש ב-Slack ערוץ בשם הזה. אפשר לבחור שם אחר לערוץ.";
	if (error instanceof UserError && error.message.startsWith("A channel name needs")) return "בשם הערוץ צריכות להיות אותיות או ספרות.";
	if (error instanceof UserError && error.message.startsWith("The project name is too long")) return "שם הפרויקט ארוך מדי. עד 50 תווים.";
	if (error instanceof UserError && error.message.startsWith("The project needs a name")) return "צריך לכתוב שם לפרויקט.";
	if (error instanceof UserError && error.message === "CLAUDE_MISSING") return "לא מצאתי את קלוד קוד במחשב הזה. מתאים כל אחד מאלה: האפליקציה של קלוד, ההרחבה Claude Code ל-VS Code או ל-Cursor, או קלוד קוד לטרמינל. מתקינים, פותחים פעם אחת ולוחצים כאן שוב. אם אין לך מנוי לקלוד, אפשר להשתתף ישר מ-Slack בלי להתקין כלום: בקשי מראש הצוות לצרף אותך לפרויקט.";
	if (error instanceof UserError && error.message.startsWith("Slack could not be reached")) return "אין כרגע גישה ל-Slack. בדקי את החיבור לאינטרנט או את הסינון.";
	return `הפעולה לא הושלמה. פרטים לתמיכה: ${error instanceof Error ? error.message : "לא ידוע"}`;
}
/** The team's window: installing, connecting and managing the team with buttons only. */
var Panel = class {
	parts;
	key = randomBytes(24).toString("base64url");
	server;
	port = 0;
	signIn = null;
	message = null;
	isReady = false;
	lastUsed = Date.now();
	constructor(parts) {
		this.parts = parts;
		this.server = createServer((request, response) => void this.answer(request, response));
	}
	/** Starts listening and returns the private address of the window. */
	listen(port) {
		this.port = port;
		return new Promise((resolve, reject) => {
			this.server.once("error", reject);
			this.server.listen(port, "localhost", () => resolve(`http://localhost:${port}/${this.key}/`));
		});
	}
	close() {
		this.server.close();
		this.server.closeAllConnections();
	}
	get root() {
		return `/${this.key}`;
	}
	linksIn(workspace) {
		return {
			root: this.root,
			base: workspace === null ? this.root : `${this.root}/w/${workspace}`
		};
	}
	async answer(request, response) {
		this.lastUsed = Date.now();
		const origin = `http://localhost:${this.port}`;
		const url = new URL(request.url ?? "/", origin);
		const isReturn = url.pathname === "/slack" && this.signIn !== null && url.searchParams.get("state") === this.signIn.state;
		if (!(request.headers.host === `localhost:${this.port}` && (isReturn || url.pathname.startsWith(`/${this.key}/`))) || request.method === "POST" && request.headers.origin !== void 0 && request.headers.origin !== origin) {
			response.writeHead(404).end();
			return;
		}
		let step;
		const path = isReturn ? [] : url.pathname.slice(this.key.length + 2).split("/").map(decodeURIComponent);
		try {
			if (isReturn) step = await this.returnFromSlack(url.searchParams.get("code"));
			else step = request.method === "POST" ? await this.act(path, await this.readForm(request)) : await this.view(path);
		} catch (error) {
			const current = path[0] === "w" ? path[1] ?? null : null;
			step = { html: errorPage(this.linksIn(current), explain(error), this.parts.workspaces(), current) };
		}
		if (step.message) this.message = step.message;
		if (step.goTo !== void 0) response.writeHead(303, {
			location: `${this.root}/${step.goTo}`,
			"referrer-policy": "same-origin"
		}).end();
		else if (step.html) show(response, step.html);
		else response.writeHead(404).end();
	}
	async readForm(request) {
		if (Number(request.headers["content-length"] ?? 0) > MAX_FORM) throw new UserError("The form is too large.");
		return new URLSearchParams(await text(request));
	}
	async view([action = "", id = "", ...rest]) {
		if (action === "join") return { goTo: "" };
		const workspaces = this.parts.workspaces();
		if (action === "invite" && isClientId(id)) {
			const joined = workspaces.find((s) => s.clientId === id);
			return joined ? { goTo: `w/${joined.workspace}/` } : { html: invitePage(this.linksIn(null), {
				clientId: id,
				workspaceName: rest[0] ?? ""
			}) };
		}
		this.isReady ||= await this.parts.installer.isInstalled();
		const [first] = workspaces;
		if (!first || !this.isReady) return { html: startPage(this.linksIn(null), first !== void 0, this.takeMessage()) };
		if (action === "add") return { html: addWorkspacePage(this.linksIn(null), workspaces, this.takeMessage()) };
		if (action === "") return { goTo: `w/${first.workspace}/` };
		if (action !== "w") return {};
		const settings = workspaces.find((s) => s.workspace === id);
		return settings ? this.viewWorkspace(settings, workspaces, rest) : { goTo: "" };
	}
	async viewWorkspace(settings, workspaces, [action = "", id = "", part = ""]) {
		const links = this.linksIn(settings.workspace);
		if (action === "leave") return { goTo: `w/${settings.workspace}/` };
		if (action === "invitation") return { html: invitationPage(links, settings) };
		const message = this.takeMessage();
		if (action === "") return { html: homePage(links, {
			settings,
			workspaces,
			projects: await this.projectStates(settings),
			message
		}) };
		if (action === "ask") return { html: askPage(links, await this.others(settings, [])) };
		if (action !== "project") return {};
		const project = await this.project(settings, id);
		if (part === "connect") return { html: connectPage(links, project, await this.parts.conversations(), this.parts.links, message) };
		const roster = this.parts.roster(settings, project);
		const members = await roster.refresh();
		if (part === "add") return { html: addPage(links, project, await this.others(settings, members.map((m) => m.id))) };
		const state = {
			project,
			members,
			user: settings.user,
			opener: roster.opener()
		};
		return { html: part === "edit" ? editPage(links, state, message) : teamPage(links, state, message) };
	}
	takeMessage() {
		const message = this.message;
		this.message = null;
		return message;
	}
	async act([action = "", id = "", ...rest], form) {
		if (action === "join") return this.join(id || null);
		if (action === "add") {
			const invitation = readPasted(form.get("client") ?? "");
			return invitation ? this.join(invitation.clientId) : {
				goTo: "add",
				message: "זה לא נראה כמו קישור הצטרפות או Client ID. מעתיקים אותו שוב, בשלמותו."
			};
		}
		if (action === "stop") {
			setImmediate(this.parts.stop);
			return { html: byePage(this.linksIn(null), null) };
		}
		const settings = this.parts.workspaces().find((s) => s.workspace === id);
		return action === "w" && settings ? this.actInWorkspace(settings, rest, form) : {};
	}
	async actInWorkspace(settings, [action = "", id = "", part = ""], form) {
		const home = `w/${settings.workspace}/`;
		if (action === "leave") {
			await this.parts.leave(settings);
			return { html: byePage(this.linksIn(null), settings) };
		}
		if (action === "open") return this.open(settings, form.get("name") ?? "", form.get("channel") ?? "");
		if (action === "ask") {
			await this.ask(settings, form.get("person") ?? "", newProject(form.get("name") ?? "").name);
			return {
				goTo: home,
				message: "הבקשה נשלחה ב-Slack. אחרי שיצרפו אותך, הפרויקט יופיע כאן."
			};
		}
		if (action !== "project") return {};
		const project = await this.project(settings, id);
		const roster = this.parts.roster(settings, project);
		const team = `${home}project/${encodeURIComponent(id)}`;
		const person = form.get("person") ?? "";
		switch (part) {
			case "connect": {
				const all = (kind) => ({
					conversations: form.getAll(`${kind}-conversation`),
					folders: form.getAll(`${kind}-folder`),
					claudeProjects: form.getAll(`${kind}-claude-project`)
				});
				this.parts.links.choose({
					...project,
					workspace: settings.workspace
				}, all("chosen"), all("offered"));
				return {
					goTo: team,
					message: "הבחירה נשמרה. שיחות שכבר היו פתוחות לפני התקנת התוסף צריך לסגור ולפתוח שוב."
				};
			}
			case "add":
				for (const chosen of form.getAll("person")) await roster.invite(chosen);
				return {
					goTo: team,
					message: form.has("person") ? "הצירוף הושלם." : "לא נבחר אף אחד."
				};
			case "remove": return {
				goTo: `${team}/edit`,
				message: await this.dismiss(roster, form.getAll("person"))
			};
			case "role":
				await roster.setLead(person, form.get("lead") === "yes");
				return {
					goTo: `${team}/edit`,
					message: "התפקיד עודכן."
				};
			default: return {};
		}
	}
	/** Removes everyone who was chosen, also when one of them cannot be removed, and tells what happened. */
	async dismiss(roster, chosen) {
		const removed = [];
		const problems = [];
		for (const person of chosen) {
			const known = roster.known().find((m) => m.id === person)?.name ?? person;
			try {
				removed.push((await roster.dismiss(person)).name);
			} catch (error) {
				problems.push(`${known} לא הוסרה. ${explain(error)}`);
			}
		}
		return [...removed.length > 0 ? [`${new Intl.ListFormat("he").format(removed)} כבר לא בצוות.`] : [], ...problems].join(" ") || "לא נבחר אף אחד.";
	}
	/** Installs what is missing and goes on to Slack. Without a client id, she joins the first workspace, or only updates. */
	async join(clientId) {
		if (clientId !== null && !isClientId(clientId)) return {};
		if (!await this.parts.installer.isInstalled()) await this.parts.installer.install();
		this.isReady = true;
		if (clientId === null && this.parts.workspaces().length > 0) return {
			goTo: "",
			message: "העדכון הושלם. הוא יפעל בשיחות חדשות בקלוד."
		};
		this.signIn = prepareSignIn(this.parts.site, this.port, clientId ?? "12894674054374.12991973303617");
		return { html: toSlackPage(this.signIn.address) };
	}
	async returnFromSlack(code) {
		const { exchange } = this.signIn;
		this.signIn = null;
		if (!code) return { html: errorPage(this.linksIn(null), "החיבור לא אושר ב-Slack, ולכן לא נשמר שום דבר.") };
		const { workspace } = await this.parts.remember(await exchange(code));
		return {
			goTo: `w/${workspace}/`,
			message: "ההצטרפות הושלמה. בקלוד קוד, התוסף יפעל בשיחות חדשות."
		};
	}
	async open(settings, name, channelName) {
		const project = newProject(name);
		await this.parts.roster(settings, project).open(chosenChannelName(channelName));
		return {
			goTo: `w/${settings.workspace}/project/${project.id}/connect`,
			message: "הפרויקט נפתח ואת ראש הצוות. עכשיו בוחרים אילו שיחות שלך שייכות אליו."
		};
	}
	async ask(settings, person, projectName) {
		const chat = this.parts.chat(settings);
		const text = addLabel("אשמח להצטרף לפרויקט. אפשר לצרף אותי בחלון \"הצוות שלי\".", "message", projectName);
		await chat.post((await openRoom(chat, REQUESTS, settings.user, [person])).id, {
			text,
			details: {
				v: 1,
				kind: "message",
				project: "request"
			}
		});
	}
	async project(settings, id) {
		const found = projectsIn(await this.parts.chat(settings).myChannels()).find((p) => p.id === id);
		if (!found) throw new UserError("PROJECT_MISSING");
		return found;
	}
	async projectStates(settings) {
		return projectsIn(await this.parts.chat(settings).myChannels()).map((project) => {
			const { conversations, folders, claudeProjects } = this.parts.links.chosenFor(project);
			return {
				project,
				conversations: conversations.length,
				folders: folders.length,
				claudeProjects: claudeProjects.length
			};
		});
	}
	async others(settings, members) {
		return (await this.parts.chat(settings).people()).filter((p) => p.id !== settings.user && !members.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, "he"));
	}
};
// src/entry/panel.ts
const IDLE_MS = 12e5;
const RECORD = "panel";
const openBrowser = testBrowser ? () => {} : openWindowsBrowser;
function stop() {
	local.remove(RECORD);
	process.exit(0);
}
/** Ends a window that is still open, for example one of an older version. */
async function stopOpenWindow() {
	const open = local.read(RECORD);
	if (!open) return;
	await fetch(new URL("stop", open.address), {
		method: "POST",
		signal: AbortSignal.timeout(5e3)
	}).catch(() => {});
	local.remove(RECORD);
}
/** Leaves nothing behind. Every step runs even when an earlier one is impossible. */
async function uninstall() {
	await stopOpenWindow();
	await Promise.all([installer.uninstall().catch(() => {}), ...workspaces.list().map(leaveSlack)]);
	try {
		downloads.clear();
	} catch {}
	local.clear();
}
/** Serves the window until nobody has used it for a while. It opens at the given page. */
async function serve(page) {
	const panel = new Panel({
		site,
		conversations: () => knownConversations(),
		links,
		workspaces: () => workspaces.list(),
		remember,
		leave: leaveSlack,
		chat: (settings) => openChat(settings),
		roster: (settings, project) => openProject(settings, project).roster,
		installer,
		stop
	});
	let address;
	try {
		address = await panel.listen(testBrowser ? testBrowser.port : RETURN_PORT);
	} catch {
		const open = local.read(RECORD);
		if (open) openBrowser(open.address + page);
		return;
	}
	local.write(RECORD, { address });
	openBrowser(address + page);
	setInterval(() => {
		if (Date.now() - panel.lastUsed >= IDLE_MS) stop();
	}, 6e4);
}
/** The shortcut leads to the version that was installed first, and updates arrive beside it. */
async function open(page = "") {
	const newest = path.join(await installer.newestPlugin(), "dist", "panel.mjs");
	spawn(process.execPath, [
		newest,
		"--serve",
		page
	], {
		detached: true,
		stdio: "ignore",
		windowsHide: true
	}).unref();
}
const [action, detail = ""] = process.argv.slice(2);
switch (action) {
	case "--serve":
		await serve(detail);
		break;
	case "--invitation": {
		const invitation = readInvitation(detail);
		await open(invitation ? invitationPath(invitation) : "");
		break;
	}
	case "--uninstall":
		await uninstall();
		break;
	case "--restart":
		await stopOpenWindow();
		await open();
		break;
	default: await open();
}
export {};
