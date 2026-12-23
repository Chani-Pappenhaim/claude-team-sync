import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { ChatError, RETURN_PORT, UserError, addLabel, array, defaultFolder, escape, folderKey, leaveSlack, linksOf, local, looseObject, newProject, object, openChat, openProject, openWindowsBrowser, page, prepareSignIn, projectsIn, readSettings, remember, show, site, string, testBrowser } from "./compose-9510fbd1.mjs";
import fs from "node:fs";
import os from "node:os";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";
// src/panel/installer.ts
const PLUGIN = "team-sync@team-tools";
const installedList = array(looseObject({
	id: string(),
	version: string().optional()
}));
const manifest = object({ version: string() });
const runProgram = (program, args) => new Promise((resolve) => {
	execFile(program, args, {
		timeout: 9e4,
		windowsHide: true
	}, (error, output, problems) => resolve({
		isDone: !error,
		output: error ? `${output}\n${problems}`.trim() : output
	}));
});
const newestFirst = (files) => files.map((file) => ({
	file,
	time: fs.statSync(file).mtimeMs
})).sort((a, b) => b.time - a.time).map(({ file }) => file);
/** Places where the Claude app and the command line version keep their program. */
function claudePrograms() {
	const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
	const roaming = process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
	const find = (folder, pattern) => fs.globSync(pattern, { cwd: folder }).map((f) => path.join(folder, f));
	return [...newestFirst([
		...find(local, "Claude-Data/*/claude-code/**/claude.exe"),
		...find(local, "Packages/Claude_*/LocalCache/Roaming/Claude/claude-code/**/claude.exe"),
		...find(roaming, "Claude/claude-code/**/claude.exe")
	]), ...find(os.homedir(), ".local/bin/claude.exe")];
}
var ClaudeInstaller = class {
	source;
	home;
	programs;
	run;
	program = null;
	/** The source is the folder that holds the marketplace. A lasting copy of it is kept at home. */
	constructor(source, home, programs = claudePrograms, run = runProgram) {
		this.source = source;
		this.home = home;
		this.programs = programs;
		this.run = run;
	}
	async isInstalled() {
		return (await this.installed())?.version === this.versionIn(this.source);
	}
	async install() {
		if (path.resolve(this.source) !== path.resolve(this.home)) {
			fs.rmSync(this.home, {
				recursive: true,
				force: true
			});
			await fs.promises.cp(this.source, this.home, { recursive: true });
		}
		if (await this.installed() !== null) {
			await this.claude([
				"plugin",
				"marketplace",
				"update",
				"team-tools"
			]);
			await this.claude([
				"plugin",
				"update",
				PLUGIN
			]);
		} else await this.claude([
			"plugin",
			"install",
			"team-sync",
			"--marketplace",
			this.home
		]);
	}
	async uninstall() {
		if (await this.installed()) await this.claude([
			"plugin",
			"uninstall",
			PLUGIN
		]);
		await this.claude([
			"plugin",
			"marketplace",
			"remove",
			"team-tools"
		]);
	}
	async installed() {
		return installedList.safeParse(JSON.parse(await this.claude([
			"plugin",
			"list",
			"--json"
		]))).data?.find((p) => p.id === PLUGIN) ?? null;
	}
	versionIn(folder) {
		const file = path.join(folder, "plugins", "team-sync", ".claude-plugin", "plugin.json");
		return manifest.parse(JSON.parse(fs.readFileSync(file, "utf8"))).version;
	}
	async claude(args) {
		this.program ??= this.findProgram();
		const { isDone, output } = await this.run(await this.program, args);
		if (!isDone) throw new UserError(`Claude Code could not change the plugin. ${output.slice(-300)}`);
		return output;
	}
	async findProgram() {
		for (const program of this.programs()) if ((await this.run(program, ["--version"])).isDone) return program;
		this.program = null;
		throw new UserError("CLAUDE_MISSING");
	}
};
// src/panel/conversations.ts
const PART_BYTES = 262144;
const RECENT_MS = 7776e6;
const MAX_TITLE = 80;
/** The Claude app gives a conversation without a folder a technical one of its own. */
const NO_FOLDER = /[\\/]scratch-workspaces[\\/]/;
/** Reads a record, or only its beginning and end because it may be very large. */
function read(file, size, isWhole) {
	const handle = fs.openSync(file, "r");
	try {
		const part = (from, length) => {
			const buffer = Buffer.alloc(length);
			return buffer.toString("utf8", 0, fs.readSync(handle, buffer, 0, length, from));
		};
		return (isWhole || size <= 2 * PART_BYTES ? part(0, size) : `${part(0, PART_BYTES)}\n${part(size - PART_BYTES, PART_BYTES)}`).split("\n").flatMap((line) => {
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
	const lines = read(file, size, false);
	const folder = folderOf(lines, file);
	const title = titleOf(lines) || titleOf(read(file, size, true));
	if (!folder || !title) return null;
	return {
		id: path.basename(file, ".jsonl"),
		folder,
		usedAt: mtimeMs,
		title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE)}…` : title
	};
}
/** Recent conversations of Claude Code on this computer, by folder. Nothing of them leaves the computer. */
async function knownConversations(root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects")) {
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
		const { folder: place, ...conversation } = found;
		const folder = NO_FOLDER.test(place) ? null : place;
		const key = folder && folderKey(folder);
		if (!folders.has(key)) folders.set(key, {
			folder,
			conversations: []
		});
		folders.get(key).conversations.push(conversation);
	}
	return [...folders.values()];
}
// src/panel/pages.ts
const inProject = ({ base }, { id }, action = "") => `${base}/project/${encodeURIComponent(id)}${action && `/${action}`}`;
const form = (action, content) => `<form method="post" action="${escape(action)}">${content}</form>`;
const back = ({ base }) => `<p class="soft"><a class="quiet" href="${base}/">חזרה לפרויקטים</a></p>`;
const note = (text) => text ? `<p class="note" role="status">${escape(text)}</p>` : "";
const name = (text) => `<bdi>${escape(text)}</bdi>`;
const people = (list, type) => `<fieldset class="people">${list.map((p) => `<label><input type="${type}" name="person" value="${escape(p.id)}"${type === "radio" ? " required" : ""}> <span>${name(p.name)}</span></label>`).join("")}</fieldset>`;
const startPage = ({ base }, isUpdate) => page(isUpdate ? "יש גרסה חדשה" : "הצטרפות לצוות", `
  <p>${isUpdate ? "לחיצה אחת מעדכנת את תיאום הצוות בקלוד." : "לחיצה אחת מתקינה את תיאום הצוות בקלוד ומחברת אותך ל-Slack."}</p>
  ${form(`${base}/join`, `<button class="button">${isUpdate ? "עדכון" : "הצטרפות"}</button>`)}
  <p class="soft">זה לוקח בערך חצי דקה. ההודעות נשלחות בשמך. שיחות אישיות ב-Slack לא נשמרות ולא מוצגות לקלוד.</p>`);
/** Moves on to Slack by itself, with a button in case the browser does not. */
const toSlackPage = (address) => page("עוברים ל-Slack", `
  <p>עוד רגע ייפתח דף האישור של Slack. לוחצים שם <bdi>Allow</bdi> וחוזרים לכאן לבד.</p>
  <a class="button" href="${escape(address)}">מעבר ל-Slack</a>`, void 0, `<meta http-equiv="refresh" content="1;url=${escape(address)}">`);
function connected({ conversations, folders }) {
	const parts = [...conversations > 0 ? [conversations === 1 ? "שיחה אחת" : `${conversations} שיחות`] : [], ...folders > 0 ? [folders === 1 ? "תיקייה אחת" : `${folders} תיקיות`] : []];
	return parts.length > 0 ? `מחוברות אצלך: ${parts.join(folders === 1 ? " ו" : " ו-")}` : "עוד לא חיברת שיחות";
}
const projectName = (label) => `<label class="field">${label}<input name="name" required maxlength="50" autocomplete="off"></label>`;
function homePage(links, settings, projects, message) {
	const row = (state) => `<li><strong>${name(state.project.name)}</strong><p class="soft">${connected(state)}</p>
    <div class="actions"><a class="quiet" href="${inProject(links, state.project, "connect")}">חיבור שיחות</a><a class="quiet" href="${inProject(links, state.project)}">הצוות</a></div></li>`;
	const list = projects.length > 0 ? `<ul class="rows">${projects.map(row).join("")}</ul>` : "<p>עוד אין לך פרויקט משותף. פותחים פרויקט חדש, או מבקשות להצטרף לפרויקט שחברה פתחה.</p>";
	return page("הפרויקטים המשותפים", `${note(message)}
  <p>שלום ${name(settings.name)}, את מחוברת לסביבת העבודה ${name(settings.workspaceName)}.</p>
  ${list}
  <details class="group"${projects.length === 0 ? " open" : ""}><summary>פתיחת פרויקט חדש</summary>${form(`${links.base}/open`, `${projectName("שם הפרויקט, כמו שכולן יראו אותו")}<button class="button">פתיחת הפרויקט</button>`)}
  <p class="soft">פותחים פעם אחת לכל פרויקט. מי שפותחת היא ראש הצוות.</p></details>
  <p class="group"><a class="quiet" href="${links.base}/ask">בקשה להצטרף לפרויקט קיים</a></p>
  <details class="soft"><summary>התנתקות</summary><p>קלוד יפסיק לקבל הודעות מהצוות במחשב הזה.</p>${form(`${links.base}/leave`, "<button class=\"quiet\">להתנתק</button>")}</details>`);
}
function askPage(links, list) {
	return page("בקשה להצטרף", `<p>תישלח הודעה ב-Slack לראש הצוות, עם בקשה לצרף אותך.</p>
  ${list.length > 0 ? form(`${links.base}/ask`, `${projectName("לאיזה פרויקט?")}<p>מי ראש הצוות?</p>${people(list, "radio")}<button class="button">שליחת בקשה</button>`) : "<p>אין עוד בנות בסביבת העבודה הזאת.</p>"}${back(links)}`);
}
/** Lets the person choose which of her own conversations belong to the project. */
function connectPage(links, project, folders, chosen, message) {
	const isOurs = (linked) => linked?.id === project.id;
	const elsewhere = (linked) => linked && !isOurs(linked) ? ` <small>(עכשיו ב-${name(linked.name)})</small>` : "";
	const choice = (kind, value, label, linked) => `<label${kind === "folder" ? " class=\"all\"" : ""}><input type="checkbox" name="chosen-${kind}" value="${escape(value)}"${isOurs(linked) ? " checked" : ""}> <span>${label}${elsewhere(linked)}</span></label><input type="hidden" name="offered-${kind}" value="${escape(value)}">`;
	const group = ({ folder, conversations }, at) => {
		const ofFolder = folder === null ? null : chosen.projectOfFolder(folder);
		const isOpen = at === 0 || isOurs(ofFolder) || conversations.some((c) => isOurs(chosen.projectOfConversation(c.id)));
		const title = folder === null ? "שיחות בלי תיקייה" : name(folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder);
		const count = conversations.length === 1 ? "שיחה אחת" : `${conversations.length} שיחות`;
		return `<details class="group"${isOpen ? " open" : ""}><summary><strong>${title}</strong> <small>${count}${folder === null ? "" : ` · ${name(folder)}`}</small></summary><fieldset class="people">${folder === null ? "" : choice("folder", folder, "כל השיחות בתיקייה הזאת, גם שיחות חדשות", ofFolder)}${conversations.map((c) => choice("conversation", c.id, name(c.title), chosen.projectOfConversation(c.id))).join("")}</fieldset></details>`;
	};
	const list = folders.length > 0 ? form(inProject(links, project, "connect"), `${folders.map(group).join("")}<button class="button">שמירה</button>`) : "<p>עוד אין שיחות בקלוד קוד במחשב הזה. אחרי שתפתחי שיחה, היא תופיע כאן.</p>";
	return page("חיבור שיחות", `${note(message)}<p>אילו שיחות שלך שייכות לפרויקט ${name(project.name)}? רק בהן יופיעו ההודעות של הצוות.</p>
  <p class="note">השיחות נשארות פרטיות. רק מה שתבקשי לשלוח יגיע לצוות, אחרי שתאשרי את הנוסח ואת הנמענות.</p>
  ${list}<p class="soft">מופיעות שיחות מ-90 הימים האחרונים. גם שמות השיחות והתיקיות נשארים רק במחשב שלך.</p>${back(links)}`);
}
function teamPage(links, { project, members, user, opener }, message) {
	const isLead = members.some((m) => m.id === user && m.isLead);
	const hidden = (m) => `<input type="hidden" name="person" value="${escape(m.id)}">`;
	const manage = (m) => {
		if (!isLead || m.id === user || m.id === opener) return "";
		return `<details><summary>ניהול</summary><div class="actions">${user === opener ? form(inProject(links, project, "role"), `${hidden(m)}<input type="hidden" name="lead" value="${m.isLead ? "no" : "yes"}"><button class="quiet">${m.isLead ? "ביטול ראש צוות" : "מינוי לראש צוות"}</button>`) : ""}${form(inProject(links, project, "remove"), `${hidden(m)}<button class="quiet">הסרה מהצוות</button>`)}</div></details>`;
	};
	const row = (m) => `<li><div class="row"><strong>${name(m.name)}</strong><span>${m.isLead ? "ראש צוות" : ""}</span></div>${manage(m)}</li>`;
	return page(`הצוות של ${escape(project.name)}`, `${note(message)}<ul class="rows">${members.map(row).join("")}</ul>
  <p><a class="quiet" href="${inProject(links, project, "connect")}">חיבור השיחות שלי</a></p>
  ${isLead ? `<a class="button" href="${inProject(links, project, "add")}">צירוף בנות</a>` : "<p>רק ראש צוות יכולה לצרף בנות.</p>"}
  <p class="soft">כדי לכתוב לצוות, מבקשים מקלוד באחת השיחות המחוברות, למשל: "תעדכני את כולן שסיימתי". לפני כל שליחה יופיעו הנוסח והנמענות לאישור שלך.</p>${back(links)}`);
}
function addPage(links, project, list) {
	return page("צירוף בנות", `<p>את מי לצרף ל-${name(project.name)}?</p>
  ${list.length > 0 ? form(inProject(links, project, "add"), `${people(list, "checkbox")}<button class="button">צירוף</button>`) : "<p>כל מי שבסביבת העבודה כבר בצוות. את מי שחסרה מזמינים קודם ל-Slack.</p>"}
  <p class="soft"><a class="quiet" href="${inProject(links, project)}">חזרה לצוות</a></p>`);
}
const byePage = ({ base }) => page("התנתקת", `<p>החיבור ל-Slack נמחק מהמחשב הזה.</p>${form(`${base}/join`, "<button class=\"quiet\">חיבור מחדש</button>")}`);
const errorPage = ({ base }, text) => page("משהו לא הסתדר", `<p class="note">${escape(text)}</p><a class="button" href="${base}/">ניסיון נוסף</a>`);
// src/panel/server.ts
const MAX_FORM = 1e5;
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
	if (error instanceof UserError && error.message.startsWith("The project name is too long")) return "שם הפרויקט ארוך מדי. עד 50 תווים.";
	if (error instanceof UserError && error.message.startsWith("The project needs a name")) return "צריך לכתוב שם לפרויקט.";
	if (error instanceof UserError && error.message === "CLAUDE_MISSING") return "לא מצאתי את קלוד קוד במחשב הזה. התקיני אותו, פתחי אותו פעם אחת ונסי שוב.";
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
	get links() {
		return { base: `/${this.key}` };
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
		try {
			if (isReturn) step = await this.returnFromSlack(url.searchParams.get("code"));
			else {
				const [action = "", id = "", part = ""] = url.pathname.slice(this.key.length + 2).split("/").map(decodeURIComponent);
				step = request.method === "POST" ? await this.act(action, id, part, await this.readForm(request)) : await this.view(action, id, part);
			}
		} catch (error) {
			step = { html: errorPage(this.links, explain(error)) };
		}
		if (step.message) this.message = step.message;
		if (step.goTo !== void 0) response.writeHead(303, {
			location: `${this.links.base}/${step.goTo}`,
			"referrer-policy": "same-origin"
		}).end();
		else if (step.html) show(response, step.html);
		else response.writeHead(404).end();
	}
	async readForm(request) {
		if (Number(request.headers["content-length"] ?? 0) > MAX_FORM) throw new UserError("The form is too large.");
		return new URLSearchParams(await text(request));
	}
	async view(action, id, part) {
		if (action === "join" || action === "leave") return { goTo: "" };
		const settings = this.parts.settings();
		this.isReady ||= await this.parts.installer.isInstalled();
		if (!settings || !this.isReady) return { html: startPage(this.links, settings !== null) };
		const message = this.message;
		this.message = null;
		if (action === "") return { html: homePage(this.links, settings, await this.projectStates(settings), message) };
		if (action === "ask") return { html: askPage(this.links, await this.others(settings, [])) };
		if (action !== "project") return {};
		const project = await this.project(id);
		if (part === "connect") return { html: connectPage(this.links, project, await this.parts.conversations(), this.parts.links(settings), message) };
		const roster = this.parts.roster(settings, project);
		const members = await roster.refresh();
		if (part === "add") return { html: addPage(this.links, project, await this.others(settings, members.map((m) => m.id))) };
		return { html: teamPage(this.links, {
			project,
			members,
			user: settings.user,
			opener: roster.opener()
		}, message) };
	}
	async act(action, id, part, form) {
		if (action === "join") return this.join();
		if (action === "stop") {
			setImmediate(this.parts.stop);
			return { html: byePage(this.links) };
		}
		if (action === "leave") {
			await this.parts.leave();
			return { html: byePage(this.links) };
		}
		const settings = this.parts.settings();
		if (!settings) return {};
		if (action === "open") return this.open(settings, form.get("name") ?? "");
		if (action === "ask") {
			await this.ask(form.get("person") ?? "", newProject(form.get("name") ?? "").name);
			return {
				goTo: "",
				message: "הבקשה נשלחה ב-Slack. אחרי שיצרפו אותך, הפרויקט יופיע כאן."
			};
		}
		if (action !== "project") return {};
		const project = await this.project(id);
		const roster = this.parts.roster(settings, project);
		const team = `project/${encodeURIComponent(id)}`;
		const person = form.get("person") ?? "";
		switch (part) {
			case "connect": {
				const all = (kind) => ({
					conversations: form.getAll(`${kind}-conversation`),
					folders: form.getAll(`${kind}-folder`)
				});
				this.parts.links(settings).choose(project, all("chosen"), all("offered"));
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
				goTo: team,
				message: `${(await roster.dismiss(person)).name} כבר לא בצוות.`
			};
			case "role":
				await roster.setLead(person, form.get("lead") === "yes");
				return {
					goTo: team,
					message: "התפקיד עודכן."
				};
			default: return {};
		}
	}
	async join() {
		if (!await this.parts.installer.isInstalled()) await this.parts.installer.install();
		this.isReady = true;
		if (this.parts.settings()) return {
			goTo: "",
			message: "העדכון הושלם. הוא יפעל בשיחות חדשות בקלוד."
		};
		this.signIn = prepareSignIn(this.parts.site, this.port);
		return { html: toSlackPage(this.signIn.address) };
	}
	async returnFromSlack(code) {
		const { exchange } = this.signIn;
		this.signIn = null;
		if (!code) return { html: errorPage(this.links, "החיבור לא אושר ב-Slack, ולכן לא נשמר שום דבר.") };
		await this.parts.remember(await exchange(code));
		return {
			goTo: "",
			message: "ההצטרפות הושלמה. בקלוד קוד, התוסף יפעל בשיחות חדשות."
		};
	}
	async open(settings, name) {
		const project = newProject(name);
		await this.parts.roster(settings, project).open();
		return {
			goTo: `project/${project.id}/connect`,
			message: "הפרויקט נפתח ואת ראש הצוות. עכשיו בוחרים אילו שיחות שלך שייכות אליו."
		};
	}
	async ask(person, projectName) {
		const chat = this.parts.chat();
		const text = addLabel("אשמח להצטרף לפרויקט. אפשר לצרף אותי בחלון \"הצוות שלי\".", "message", projectName);
		await chat.post(await chat.openDirect([person]), {
			text,
			details: {
				v: 1,
				kind: "message",
				project: "request"
			}
		});
	}
	async project(id) {
		const found = projectsIn(await this.parts.chat().myChannels()).find((p) => p.id === id);
		if (!found) throw new UserError("PROJECT_MISSING");
		return found;
	}
	async projectStates(settings) {
		const links = this.parts.links(settings);
		return projectsIn(await this.parts.chat().myChannels()).map((project) => {
			const { conversations, folders } = links.chosenFor(project);
			return {
				project,
				conversations: conversations.length,
				folders: folders.length
			};
		});
	}
	async others({ user }, members) {
		return (await this.parts.chat().people()).filter((p) => p.id !== user && !members.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, "he"));
	}
};
// src/entry/panel.ts
const IDLE_MS = 12e5;
const RECORD = "panel";
const installer = new ClaudeInstaller(path.resolve(import.meta.dirname, "..", "..", ".."), path.join(defaultFolder(), "app"));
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
	await Promise.all([installer.uninstall().catch(() => {}), readSettings() && leaveSlack()]);
	local.clear();
}
/** Serves the window until nobody has used it for a while. */
async function serve() {
	const panel = new Panel({
		site,
		conversations: () => knownConversations(),
		links: linksOf,
		settings: readSettings,
		remember,
		leave: leaveSlack,
		chat: openChat,
		roster: (settings, project) => openProject(settings, project).roster,
		installer,
		stop
	});
	let address;
	try {
		address = await panel.listen(testBrowser ? testBrowser.port : RETURN_PORT);
	} catch {
		const open = local.read(RECORD);
		if (open) openBrowser(open.address);
		return;
	}
	local.write(RECORD, { address });
	openBrowser(address);
	setInterval(() => {
		if (Date.now() - panel.lastUsed >= IDLE_MS) stop();
	}, 6e4);
}
if (process.argv.includes("--serve")) await serve();
else if (process.argv.includes("--uninstall")) await uninstall();
else {
	if (process.argv.includes("--restart")) await stopOpenWindow();
	spawn(process.execPath, [import.meta.filename, "--serve"], {
		detached: true,
		stdio: "ignore",
		windowsHide: true
	}).unref();
}
export {};
