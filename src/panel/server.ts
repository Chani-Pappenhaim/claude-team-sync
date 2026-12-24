import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { text } from 'node:stream/consumers';
import { readPasted } from '../adapters/invitation.ts';
import { CLIENT_ID, isClientId, RETURN_PATH } from '../adapters/slack-app.ts';
import type { Connection } from '../adapters/slack-session.ts';
import { prepareSignIn, show, type SignInRequest } from '../adapters/slack-sign-in.ts';
import type { Project, Settings, TeamChat } from '../app/ports.ts';
import type { Roster } from '../app/roster.ts';
import type { ConversationLinks } from '../app/links.ts';
import { openRoom, type RoomKind } from '../app/rooms.ts';
import { chosenChannelName, newProject, projectsIn } from '../core/channel.ts';
import { ChatError, UserError } from '../core/errors.ts';
import { addLabel } from '../core/message.ts';
import type { ConversationGroup } from './conversations.ts';
import type { Installer } from '../adapters/claude-installer.ts';
import * as pages from './pages.ts';

const MAX_FORM = 100_000;
/** A private channel between a person who asks to join and the lead. It belongs to no project, so it is never read. */
const REQUESTS: RoomKind = { mark: 'team-sync request', name: 'team-request' };

export interface PanelParts {
  site: string;
  installer: Pick<Installer, 'isInstalled' | 'install'>;
  conversations: () => Promise<ConversationGroup[]>;
  links: ConversationLinks;
  workspaces: () => Settings[];
  remember: (connection: Connection) => Promise<Settings>;
  leave: (settings: Settings) => Promise<unknown>;
  /** Ends the program behind the window. */
  stop: () => void;
  chat: (settings: Settings) => TeamChat;
  roster: (settings: Settings, project: Project) => Roster;
}

/** What the person did, and where to go next. */
interface Step {
  html?: string;
  goTo?: string;
  message?: string;
}

/** Explains a problem in the language of the window. */
function explain(error: unknown): string {
  if (error instanceof ChatError) {
    const known: Record<string, string> = {
      ratelimited: 'Slack ביקש להאט. נסי שוב בעוד דקה.',
      restricted_action: 'ההגדרות של סביבת העבודה ב-Slack לא מאפשרות לך לעשות את זה. אפשר לפנות למנהלת שלה.',
      missing_scope: 'לאפליקציה ב-Slack חסרה הרשאה.',
      cant_kick_from_channel: 'Slack לא מאפשר להסיר אותה מהערוץ.',
      is_archived: 'הערוץ של הצוות נסגר ב-Slack.',
    };
    return known[error.code] ?? `Slack לא אישר את הפעולה (${error.code}).`;
  }
  if (error instanceof UserError && error.message === 'PROJECT_MISSING') return 'את לא בצוות של הפרויקט הזה, או שהוא נסגר ב-Slack.';
  if (error instanceof UserError && error.message === 'PROJECT_EXISTS') return 'כבר יש לך פרויקט בשם הזה. אפשר לבחור שם אחר.';
  if (error instanceof UserError && error.message.startsWith('Slack already has a channel')) return 'כבר יש ב-Slack ערוץ בשם הזה. אפשר לבחור שם אחר לערוץ.';
  if (error instanceof UserError && error.message.startsWith('A channel name needs')) return 'בשם הערוץ צריכות להיות אותיות או ספרות.';
  if (error instanceof UserError && error.message.startsWith('The project name is too long')) return 'שם הפרויקט ארוך מדי. עד 50 תווים.';
  if (error instanceof UserError && error.message.startsWith('The project needs a name')) return 'צריך לכתוב שם לפרויקט.';
  if (error instanceof UserError && error.message === 'CLAUDE_MISSING') return 'לא מצאתי את קלוד קוד במחשב הזה. מתאים כל אחד מאלה: האפליקציה של קלוד, ההרחבה Claude Code ל-VS Code או ל-Cursor, או קלוד קוד לטרמינל. מתקינים, פותחים פעם אחת ולוחצים כאן שוב. אם אין לך מנוי לקלוד, אפשר להשתתף ישר מ-Slack בלי להתקין כלום: בקשי מראש הצוות לצרף אותך לפרויקט.';
  if (error instanceof UserError && error.message.startsWith('Slack could not be reached')) return 'אין כרגע גישה ל-Slack. בדקי את החיבור לאינטרנט או את הסינון.';
  return `הפעולה לא הושלמה. פרטים לתמיכה: ${error instanceof Error ? error.message : 'לא ידוע'}`;
}

/** The team's window: installing, connecting and managing the team with buttons only. */
export class Panel {
  private readonly parts: PanelParts;
  private readonly key = randomBytes(24).toString('base64url');
  private readonly server: Server;
  private port = 0;
  private signIn: SignInRequest | null = null;
  private message: string | null = null;
  private isReady = false;
  lastUsed = Date.now();

  constructor(parts: PanelParts) {
    this.parts = parts;
    this.server = createServer((request, response) => void this.answer(request, response));
  }

  /** Starts listening and returns the private address of the window. */
  listen(port: number): Promise<string> {
    this.port = port;
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, 'localhost', () => resolve(`http://localhost:${port}/${this.key}/`));
    });
  }

  close(): void {
    this.server.close();
    this.server.closeAllConnections();
  }

  private get root(): string {
    return `/${this.key}`;
  }

  private linksIn(workspace: string | null): pages.Links {
    return { root: this.root, base: workspace === null ? this.root : `${this.root}/w/${workspace}` };
  }

  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    this.lastUsed = Date.now();
    const origin = `http://localhost:${this.port}`;
    const url = new URL(request.url ?? '/', origin);
    const isReturn = url.pathname === RETURN_PATH && this.signIn !== null && url.searchParams.get('state') === this.signIn.state;
    const isOurs = request.headers.host === `localhost:${this.port}` && (isReturn || url.pathname.startsWith(`/${this.key}/`));
    // Other sites open in the same browser must not be able to press buttons here.
    if (!isOurs || (request.method === 'POST' && request.headers.origin !== undefined && request.headers.origin !== origin)) {
      return void response.writeHead(404).end();
    }
    let step: Step;
    const path = isReturn ? [] : url.pathname.slice(this.key.length + 2).split('/').map(decodeURIComponent);
    try {
      if (isReturn) step = await this.returnFromSlack(url.searchParams.get('code'));
      else step = request.method === 'POST' ? await this.act(path, await this.readForm(request)) : await this.view(path);
    } catch (error) {
      const current = path[0] === 'w' ? (path[1] ?? null) : null;
      step = { html: pages.errorPage(this.linksIn(current), explain(error), this.parts.workspaces(), current) };
    }
    if (step.message) this.message = step.message;
    if (step.goTo !== undefined) response.writeHead(303, { location: `${this.root}/${step.goTo}`, 'referrer-policy': 'same-origin' }).end();
    else if (step.html) show(response, step.html);
    else response.writeHead(404).end();
  }

  private async readForm(request: IncomingMessage): Promise<URLSearchParams> {
    if (Number(request.headers['content-length'] ?? 0) > MAX_FORM) throw new UserError('The form is too large.');
    return new URLSearchParams(await text(request));
  }

  private async view([action = '', id = '', ...rest]: string[]): Promise<Step> {
    // Reloading the page that follows a button starts over.
    if (action === 'join') return { goTo: '' };
    const workspaces = this.parts.workspaces();
    if (action === 'invite' && isClientId(id)) {
      const joined = workspaces.find((s) => s.clientId === id);
      return joined ? { goTo: `w/${joined.workspace}/` } : { html: pages.invitePage(this.linksIn(null), { clientId: id, workspaceName: rest[0] ?? '' }) };
    }
    this.isReady ||= await this.parts.installer.isInstalled();
    const [first] = workspaces;
    if (!first || !this.isReady) return { html: pages.startPage(this.linksIn(null), first !== undefined, this.takeMessage()) };
    if (action === 'add') return { html: pages.addWorkspacePage(this.linksIn(null), workspaces, this.takeMessage()) };
    if (action === '') return { goTo: `w/${first.workspace}/` };
    if (action !== 'w') return {};
    const settings = workspaces.find((s) => s.workspace === id);
    return settings ? this.viewWorkspace(settings, workspaces, rest) : { goTo: '' };
  }

  private async viewWorkspace(settings: Settings, workspaces: Settings[], [action = '', id = '', part = '']: string[]): Promise<Step> {
    const links = this.linksIn(settings.workspace);
    if (action === 'leave') return { goTo: `w/${settings.workspace}/` };
    if (action === 'invitation') return { html: pages.invitationPage(links, settings) };
    const message = this.takeMessage();
    if (action === '') return { html: pages.homePage(links, { settings, workspaces, projects: await this.projectStates(settings), message }) };
    if (action === 'ask') return { html: pages.askPage(links, await this.others(settings, [])) };
    if (action !== 'project') return {};
    const project = await this.project(settings, id);
    if (part === 'connect') {
      return { html: pages.connectPage(links, project, await this.parts.conversations(), this.parts.links, message) };
    }
    const roster = this.parts.roster(settings, project);
    const members = await roster.refresh();
    if (part === 'add') return { html: pages.addPage(links, project, await this.others(settings, members.map((m) => m.id))) };
    const state = { project, members, user: settings.user, opener: roster.opener() };
    return { html: part === 'edit' ? pages.editPage(links, state, message) : pages.teamPage(links, state, message) };
  }

  private takeMessage(): string | null {
    const message = this.message;
    this.message = null;
    return message;
  }

  private async act([action = '', id = '', ...rest]: string[], form: URLSearchParams): Promise<Step> {
    if (action === 'join') return this.join(id || null);
    if (action === 'add') {
      const invitation = readPasted(form.get('client') ?? '');
      return invitation ? this.join(invitation.clientId) : { goTo: 'add', message: 'זה לא נראה כמו קישור הצטרפות או Client ID. מעתיקים אותו שוב, בשלמותו.' };
    }
    if (action === 'stop') {
      setImmediate(this.parts.stop);
      return { html: pages.byePage(this.linksIn(null), null) };
    }
    const settings = this.parts.workspaces().find((s) => s.workspace === id);
    return action === 'w' && settings ? this.actInWorkspace(settings, rest, form) : {};
  }

  private async actInWorkspace(settings: Settings, [action = '', id = '', part = '']: string[], form: URLSearchParams): Promise<Step> {
    const home = `w/${settings.workspace}/`;
    if (action === 'leave') {
      await this.parts.leave(settings);
      return { html: pages.byePage(this.linksIn(null), settings) };
    }
    if (action === 'open') return this.open(settings, form.get('name') ?? '', form.get('channel') ?? '');
    if (action === 'ask') {
      await this.ask(settings, form.get('person') ?? '', newProject(form.get('name') ?? '').name);
      return { goTo: home, message: 'הבקשה נשלחה ב-Slack. אחרי שיצרפו אותך, הפרויקט יופיע כאן.' };
    }
    if (action !== 'project') return {};
    const project = await this.project(settings, id);
    const roster = this.parts.roster(settings, project);
    const team = `${home}project/${encodeURIComponent(id)}`;
    const person = form.get('person') ?? '';
    switch (part) {
      case 'connect': {
        const all = (kind: string) => ({ conversations: form.getAll(`${kind}-conversation`), folders: form.getAll(`${kind}-folder`), claudeProjects: form.getAll(`${kind}-claude-project`) });
        this.parts.links.choose({ ...project, workspace: settings.workspace }, all('chosen'), all('offered'));
        return { goTo: team, message: 'הבחירה נשמרה. שיחות שכבר היו פתוחות לפני התקנת התוסף צריך לסגור ולפתוח שוב.' };
      }
      case 'add': {
        for (const chosen of form.getAll('person')) await roster.invite(chosen);
        return { goTo: team, message: form.has('person') ? 'הצירוף הושלם.' : 'לא נבחר אף אחד.' };
      }
      case 'remove':
        return { goTo: `${team}/edit`, message: await this.dismiss(roster, form.getAll('person')) };
      case 'role':
        await roster.setLead(person, form.get('lead') === 'yes');
        return { goTo: `${team}/edit`, message: 'התפקיד עודכן.' };
      default:
        return {};
    }
  }

  /** Removes everyone who was chosen, also when one of them cannot be removed, and tells what happened. */
  private async dismiss(roster: Roster, chosen: string[]): Promise<string> {
    const removed: string[] = [];
    const problems: string[] = [];
    for (const person of chosen) {
      const known = roster.known().find((m) => m.id === person)?.name ?? person;
      try {
        removed.push((await roster.dismiss(person)).name);
      } catch (error) {
        problems.push(`${known} לא הוסרה. ${explain(error)}`);
      }
    }
    const done = removed.length > 0 ? [`${new Intl.ListFormat('he').format(removed)} כבר לא בצוות.`] : [];
    return [...done, ...problems].join(' ') || 'לא נבחר אף אחד.';
  }

  /** Installs what is missing and goes on to Slack. Without a client id, she joins the first workspace, or only updates. */
  private async join(clientId: string | null): Promise<Step> {
    if (clientId !== null && !isClientId(clientId)) return {};
    if (!(await this.parts.installer.isInstalled())) await this.parts.installer.install();
    this.isReady = true;
    if (clientId === null && this.parts.workspaces().length > 0) return { goTo: '', message: 'העדכון הושלם. הוא יפעל בשיחות חדשות בקלוד.' };
    this.signIn = prepareSignIn(this.parts.site, this.port, clientId ?? CLIENT_ID);
    return { html: pages.toSlackPage(this.signIn.address) };
  }

  private async returnFromSlack(code: string | null): Promise<Step> {
    const { exchange } = this.signIn!;
    this.signIn = null;
    if (!code) return { html: pages.errorPage(this.linksIn(null), 'החיבור לא אושר ב-Slack, ולכן לא נשמר שום דבר.') };
    const { workspace } = await this.parts.remember(await exchange(code));
    return { goTo: `w/${workspace}/`, message: 'ההצטרפות הושלמה. בקלוד קוד, התוסף יפעל בשיחות חדשות.' };
  }

  private async open(settings: Settings, name: string, channelName: string): Promise<Step> {
    const project = newProject(name);
    await this.parts.roster(settings, project).open(chosenChannelName(channelName));
    return { goTo: `w/${settings.workspace}/project/${project.id}/connect`, message: 'הפרויקט נפתח ואת ראש הצוות. עכשיו בוחרים אילו שיחות שלך שייכות אליו.' };
  }

  private async ask(settings: Settings, person: string, projectName: string): Promise<void> {
    const chat = this.parts.chat(settings);
    const text = addLabel('אשמח להצטרף לפרויקט. אפשר לצרף אותי בחלון "הצוות שלי".', 'message', projectName);
    await chat.post((await openRoom(chat, REQUESTS, settings.user, [person])).id, { text, details: { v: 1, kind: 'message', project: 'request' } });
  }

  private async project(settings: Settings, id: string): Promise<Project> {
    const found = projectsIn(await this.parts.chat(settings).myChannels()).find((p) => p.id === id);
    if (!found) throw new UserError('PROJECT_MISSING');
    return found;
  }

  private async projectStates(settings: Settings): Promise<pages.ProjectState[]> {
    return projectsIn(await this.parts.chat(settings).myChannels()).map((project) => {
      const { conversations, folders, claudeProjects } = this.parts.links.chosenFor(project);
      return { project, conversations: conversations.length, folders: folders.length, claudeProjects: claudeProjects.length };
    });
  }

  private async others(settings: Settings, members: string[]) {
    const people = await this.parts.chat(settings).people();
    return people.filter((p) => p.id !== settings.user && !members.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'he'));
  }
}
