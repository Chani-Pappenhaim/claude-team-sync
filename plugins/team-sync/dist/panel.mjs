import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { ChatError, RETURN_PORT, UserError, addLabel, array, channelOf, defaultFolder, detectProject, escape, leaveSlack, local, looseObject, object, openChat, openProject, openWindowsBrowser, page, prepareSignIn, readSettings, record, remember, show, site, string, unknown } from "./compose-f1fb080e.mjs";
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
		if (!isDone) throw new UserError(`Claude Code could not install the plugin. ${output.slice(-300)}`);
		return output;
	}
	async findProgram() {
		for (const program of this.programs()) if ((await this.run(program, ["--version"])).isDone) return program;
		this.program = null;
		throw new UserError("CLAUDE_MISSING");
	}
};
// src/panel/projects.ts
const claudeRecord = object({ projects: record(string(), unknown()).default({}) });
/** Shared projects that were opened in Claude Code on this computer. */
async function knownProjects(record = path.join(os.homedir(), ".claude.json")) {
	let folders;
	try {
		folders = Object.keys(claudeRecord.parse(JSON.parse(fs.readFileSync(record, "utf8"))).projects);
	} catch {
		return [];
	}
	const found = await Promise.all(folders.filter((f) => fs.existsSync(f)).map(detectProject));
	return [...new Map(found.filter((p) => p !== null).map((p) => [p.id, p])).values()].sort((a, b) => a.name.localeCompare(b.name));
}
// src/panel/pages.ts
const inProject = ({ base }, { id }, action = "") => `${base}/project/${encodeURIComponent(id)}${action && `/${action}`}`;
const form = (action, content) => `<form method="post" action="${escape(action)}">${content}</form>`;
const back = ({ base }) => `<p class="soft"><a class="quiet" href="${base}/">חזרה לפרויקטים שלי</a></p>`;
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
function homePage(links, settings, projects, message) {
	const row = ({ project, isInTeam }) => `<li><div class="row"><strong>${name(project.name)}</strong>${isInTeam ? `<a class="quiet" href="${inProject(links, project)}">הצוות</a>` : ""}</div>${isInTeam ? "" : `<div class="actions"><a class="quiet" href="${inProject(links, project, "ask")}">בקשה להצטרף</a>${form(inProject(links, project, "open"), "<button class=\"quiet\">פתיחת צוות חדש</button>")}</div>`}</li>`;
	const list = projects.length > 0 ? `<ul class="rows">${projects.map(row).join("")}</ul>` : "<p>עוד אין כאן פרויקטים. אחרי שתפתחי בקלוד קוד פרויקט שמחובר ל-Git, הוא יופיע כאן.</p>";
	return page("הפרויקטים שלי", `${note(message)}
  <p>שלום ${name(settings.name)}, את מחוברת לסביבת העבודה ${name(settings.workspaceName)}.</p>
  ${list}
  <details class="soft"><summary>התנתקות</summary><p>קלוד יפסיק לקבל הודעות מהצוות במחשב הזה.</p>${form(`${links.base}/leave`, "<button class=\"quiet\">להתנתק</button>")}</details>`);
}
function askPage(links, project, list) {
	return page("בקשה להצטרף", `<p>מי ראש הצוות של ${name(project.name)}? תישלח אליה הודעה ב-Slack עם בקשה לצרף אותך.</p>
  ${list.length > 0 ? form(inProject(links, project, "ask"), `${people(list, "radio")}<button class="button">שליחת בקשה</button>`) : "<p>אין עוד בנות בסביבת העבודה הזאת.</p>"}${back(links)}`);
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
  ${isLead ? `<a class="button" href="${inProject(links, project, "add")}">צירוף בנות</a>` : "<p>רק ראש צוות יכולה לצרף בנות.</p>"}
  <p class="soft">כדי לכתוב לצוות, פותחים שיחה חדשה בקלוד קוד בפרויקט הזה ומבקשים, למשל: "תעדכני את כולן שסיימתי".</p>${back(links)}`);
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
			"referrer-policy": "no-referrer"
		}).end();
		else if (step.html) show(response, step.html);
		else response.writeHead(404).end();
	}
	async readForm(request) {
		if (Number(request.headers["content-length"] ?? 0) > MAX_FORM) throw new UserError("The form is too large.");
		return new URLSearchParams(await text(request));
	}
	async view(action, id, part) {
		const settings = this.parts.settings();
		this.isReady ||= await this.parts.installer.isInstalled();
		if (!settings || !this.isReady) return { html: startPage(this.links, settings !== null) };
		const message = this.message;
		this.message = null;
		if (action === "") return { html: homePage(this.links, settings, await this.projectStates(), message) };
		if (action !== "project") return {};
		const project = await this.project(id);
		if (part === "ask") return { html: askPage(this.links, project, await this.others(settings, [])) };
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
		if (action === "leave") {
			await this.parts.leave();
			return { html: byePage(this.links) };
		}
		const settings = this.parts.settings();
		if (action !== "project" || !settings) return {};
		const project = await this.project(id);
		const roster = this.parts.roster(settings, project);
		const team = `project/${encodeURIComponent(id)}`;
		const person = form.get("person") ?? "";
		switch (part) {
			case "open":
				await roster.open();
				return {
					goTo: team,
					message: "הצוות נפתח ואת ראש הצוות. עכשיו אפשר לצרף בנות."
				};
			case "ask":
				await this.ask(project, person);
				return {
					goTo: "",
					message: "הבקשה נשלחה ב-Slack. אחרי שיצרפו אותך, הפרויקט יופיע כאן עם הצוות."
				};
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
	async ask(project, person) {
		const chat = this.parts.chat();
		const text = addLabel("אשמח להצטרף לצוות של הפרויקט. אפשר לצרף אותי בחלון \"הצוות שלי\".", "message", project.name);
		await chat.post(await chat.openDirect([person]), {
			text,
			details: {
				v: 1,
				kind: "message",
				project: project.id
			}
		});
	}
	async project(id) {
		const found = (await this.parts.projects()).find((p) => p.id === id);
		if (!found) throw new UserError("This project is not open in Claude Code on this computer.");
		return found;
	}
	async projectStates() {
		const [projects, channels] = await Promise.all([this.parts.projects(), this.parts.chat().myChannels()]);
		return projects.map((project) => ({
			project,
			isInTeam: channelOf(channels, project.id) !== null
		}));
	}
	async others({ user }, members) {
		return (await this.parts.chat().people()).filter((p) => p.id !== user && !members.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, "he"));
	}
};
// src/panel/shortcut.ts
const NAME = "הצוות שלי.lnk";
/** Puts a shortcut to the team's window on the desktop. Joining goes on without it when Windows refuses. */
function createShortcut(program, folder = "") {
	const powershell = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
	const script = [
		"$shell = New-Object -ComObject WScript.Shell",
		"$folder = if ($env:TEAM_SYNC_FOLDER) { $env:TEAM_SYNC_FOLDER } else { [Environment]::GetFolderPath('Desktop') }",
		"$link = $shell.CreateShortcut((Join-Path $folder $env:TEAM_SYNC_LINK))",
		"$link.TargetPath = $env:TEAM_SYNC_NODE",
		"$link.Arguments = [char]34 + $env:TEAM_SYNC_PROGRAM + [char]34",
		"$link.WindowStyle = 7",
		"$link.Save()"
	].join("; ");
	const child = spawn(powershell, [
		"-NoProfile",
		"-NonInteractive",
		"-Command",
		script
	], {
		env: {
			...process.env,
			TEAM_SYNC_LINK: NAME,
			TEAM_SYNC_FOLDER: folder,
			TEAM_SYNC_NODE: process.execPath,
			TEAM_SYNC_PROGRAM: program
		},
		stdio: "ignore",
		windowsHide: true
	});
	return new Promise((resolve) => {
		child.on("error", () => resolve());
		child.on("close", () => resolve());
	});
}
// src/entry/panel.ts
const IDLE_MS = 12e5;
const RECORD = "panel";
const home = path.join(defaultFolder(), "app");
/** Serves the window until nobody has used it for a while. */
async function serve() {
	const installer = new ClaudeInstaller(path.resolve(import.meta.dirname, "..", "..", ".."), home);
	const panel = new Panel({
		site,
		projects: () => knownProjects(),
		settings: readSettings,
		remember,
		leave: leaveSlack,
		chat: openChat,
		roster: (settings, project) => openProject(settings, project).roster,
		installer: {
			isInstalled: () => installer.isInstalled(),
			install: async () => {
				await installer.install();
				await createShortcut(path.join(home, "plugins", "team-sync", "dist", "panel.mjs"));
			}
		}
	});
	let address;
	try {
		address = await panel.listen(RETURN_PORT);
	} catch {
		const open = local.read(RECORD);
		if (open) openWindowsBrowser(open.address);
		return;
	}
	local.write(RECORD, { address });
	openWindowsBrowser(address);
	setInterval(() => {
		if (Date.now() - panel.lastUsed < IDLE_MS) return;
		local.remove(RECORD);
		process.exit(0);
	}, 6e4);
}
if (process.argv.includes("--serve")) await serve();
else spawn(process.execPath, [import.meta.filename, "--serve"], {
	detached: true,
	stdio: "ignore",
	windowsHide: true
}).unref();
export {};
