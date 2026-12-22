import tls from 'node:tls';
import { z } from 'zod';
import type { StoreInfo, TeamStore } from '../app/ports.ts';
import { UserError } from '../core/errors.ts';
import type { StoredEntry } from '../core/message.ts';

const PAGE = 100;
const LEADS_FILE = 'team.json';
const ROSTER_TITLE = 'team-sync: members';
const projectTitle = (project: string) => `team-sync: ${project}`;

const comment = z
  .object({ id: z.number(), user: z.object({ login: z.string() }).nullable(), body: z.string().nullish(), created_at: z.string(), updated_at: z.string() })
  .transform((c): StoredEntry => ({
    id: c.id, author: c.user?.login.toLowerCase() ?? '', body: c.body ?? '', createdAt: c.created_at, updatedAt: c.updated_at,
  }));
const issue = z.object({ number: z.number(), title: z.string(), pull_request: z.unknown().optional() });
const repository = z.object({
  private: z.boolean(),
  owner: z.object({ login: z.string(), type: z.string() }),
  permissions: z.object({ admin: z.boolean(), maintain: z.boolean().optional() }).optional(),
});
const account = z.object({ login: z.string() });
const file = z.object({ sha: z.string(), content: z.string() });
const leadsFile = z.object({ leads: z.array(z.string()) });

class StatusError extends UserError {
  readonly status: number;

  constructor(status: number) {
    const reasons: Record<number, string> = {
      401: 'GitHub did not accept the sign-in on this computer. Sign in to GitHub through git again.',
      403: 'GitHub refused. The signed-in account may lack permission for this, or too many requests were made.',
      404: 'GitHub could not find this, or the signed-in account has no access to it.',
    };
    super(reasons[status] ?? `GitHub answered with an unexpected status (${status}).`);
    this.status = status;
  }
}

let certificatesReady = false;

/** Accepts certificates installed in the operating system, as content filters need. */
function useSystemCertificates(): void {
  if (certificatesReady) return;
  certificatesReady = true;
  tls.setDefaultCACertificates([...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]);
}

export interface GitHubOptions {
  signIn: () => Promise<string>;
  api?: string;
  timeoutMs?: number;
}

/** Keeps the team's entries as issue comments in one private GitHub repository. */
export class GitHubStore implements TeamStore {
  private readonly repository: string;
  private readonly api: string;
  private readonly timeoutMs: number;
  private readonly signIn: () => Promise<string>;
  private readonly channels = new Map<string, number>();
  private token: Promise<string> | null = null;

  constructor(repositoryName: string, { signIn, api = 'https://api.github.com', timeoutMs = 10_000 }: GitHubOptions) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repositoryName)) throw new UserError('Write the messages repository as "owner/name".');
    this.repository = repositoryName;
    this.api = api;
    this.timeoutMs = timeoutMs;
    this.signIn = signIn;
  }

  async whoAmI(): Promise<string> {
    return account.parse(await this.call('GET', '/user')).login.toLowerCase();
  }

  async info(): Promise<StoreInfo> {
    const found = repository.parse(await this.inRepository('GET', ''));
    return {
      isPrivate: found.private,
      personalOwner: found.owner.type === 'User' ? found.owner.login.toLowerCase() : null,
      canManage: found.permissions?.admin ?? false,
    };
  }

  registrations(): Promise<StoredEntry[]> {
    return this.entries(ROSTER_TITLE);
  }

  async register(body: string, existingId?: number): Promise<void> {
    if (existingId) await this.inRepository('PATCH', `/issues/comments/${existingId}`, { body });
    else await this.post(ROSTER_TITLE, body);
  }

  async leads(): Promise<string[] | null> {
    const found = await this.leadsFile();
    return found && leadsFile.parse(JSON.parse(Buffer.from(found.content, 'base64').toString('utf8'))).leads.map((l) => l.toLowerCase());
  }

  async saveLeads(logins: string[]): Promise<void> {
    const sha = (await this.leadsFile())?.sha;
    const content = Buffer.from(`${JSON.stringify({ leads: logins }, null, 2)}\n`).toString('base64');
    await this.inRepository('PUT', `/contents/${LEADS_FILE}`, { message: 'chore: update team leads', content, ...(sha && { sha }) });
  }

  messages(project: string, since: string): Promise<StoredEntry[]> {
    return this.entries(projectTitle(project), since);
  }

  append(project: string, body: string): Promise<StoredEntry> {
    return this.post(projectTitle(project), body);
  }

  async remove(id: number): Promise<void> {
    await this.inRepository('DELETE', `/issues/comments/${id}`);
  }

  async addPerson(login: string): Promise<void> {
    await this.inRepository('PUT', `/collaborators/${encodeURIComponent(login)}`, (await this.info()).personalOwner ? {} : { permission: 'triage' });
  }

  async removePerson(login: string): Promise<void> {
    await this.inRepository('DELETE', `/collaborators/${encodeURIComponent(login)}`);
  }

  private async leadsFile() {
    try {
      return file.parse(await this.inRepository('GET', `/contents/${LEADS_FILE}`));
    } catch (error) {
      if (error instanceof StatusError && error.status === 404) return null;
      throw error;
    }
  }

  private async entries(title: string, since?: string): Promise<StoredEntry[]> {
    const channel = await this.findChannel(title);
    if (!channel) return [];
    const query = since ? `since=${encodeURIComponent(since)}&` : '';
    return z.array(comment).parse(await this.pages(`/issues/${channel}/comments?${query}`));
  }

  private async post(title: string, body: string): Promise<StoredEntry> {
    const channel = (await this.findChannel(title)) ?? (await this.openChannel(title));
    return comment.parse(await this.inRepository('POST', `/issues/${channel}/comments`, { body }));
  }

  /** The oldest channel wins when two teammates opened one at the same moment. */
  private async findChannel(title: string): Promise<number | null> {
    const known = this.channels.get(title);
    if (known) return known;
    const issues = z.array(issue).parse(await this.pages('/issues?state=all&'));
    const numbers = issues.filter((i) => i.title === title && !i.pull_request).map((i) => i.number);
    if (numbers.length === 0) return null;
    const oldest = Math.min(...numbers);
    this.channels.set(title, oldest);
    return oldest;
  }

  private async openChannel(title: string): Promise<number> {
    const created = issue.parse(await this.inRepository('POST', '/issues', { title, body: 'Kept by the team-sync plugin.' }));
    return (await this.findChannel(title)) ?? created.number;
  }

  private async pages(path: string): Promise<unknown[]> {
    const items: unknown[] = [];
    for (let page = 1; ; page++) {
      const batch = z.array(z.unknown()).parse(await this.inRepository('GET', `${path}per_page=${PAGE}&page=${page}`));
      items.push(...batch);
      if (batch.length < PAGE) return items;
    }
  }

  private inRepository(method: string, path: string, body?: object): Promise<unknown> {
    return this.call(method, `/repos/${this.repository}${path}`, body);
  }

  private async call(method: string, path: string, body?: object): Promise<unknown> {
    useSystemCertificates();
    this.token ??= this.signIn();
    const token = await this.token.catch((error: unknown) => {
      this.token = null;
      throw error;
    });
    const response = await fetch(`${this.api}${path}`, {
      method,
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'claude-team-sync',
      },
      ...(body && { body: JSON.stringify(body) }),
    }).catch(() => {
      throw new UserError('GitHub could not be reached. Check the internet connection or the content filter.');
    });
    if (response.status === 401) this.token = null;
    if (!response.ok) throw new StatusError(response.status);
    return response.status === 204 ? null : response.json();
  }
}
