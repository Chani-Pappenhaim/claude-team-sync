import http from 'node:http';
import type { AddressInfo } from 'node:net';

interface Comment { id: number; issue: number; user: { login: string }; body: string; created_at: string; updated_at: string }

/** A small in-memory GitHub with one repository. The token of a user is their login. */
export class FakeGitHub {
  isPrivate = true;
  ownerType: 'User' | 'Organization' = 'User';
  owner = 'Lea';
  collaborators = new Set<string>();
  comments: Comment[] = [];
  issues: { number: number; title: string }[] = [];
  file: { sha: string; content: string } | null = null;
  requests: string[] = [];
  private nextId = 1000;
  private server = http.createServer((req, res) => void this.handle(req, res));

  async start(): Promise<string> {
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((done) => this.server.close(done));
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const login = (req.headers.authorization ?? '').replace(/^Bearer ?/, '');
    this.requests.push(`${req.method} ${req.url}`);
    const [status, data] = login === '' ? [401, {}] : this.route(req.method!, new URL(req.url!, 'http://x'), login, body);
    res.writeHead(status, { 'content-type': 'application/json' }).end(status === 204 ? undefined : JSON.stringify(data));
  }

  private route(method: string, url: URL, login: string, body: any): [number, unknown] {
    const isOwner = login === this.owner;
    const canWrite = isOwner || (this.ownerType === 'User' && this.collaborators.has(login));
    if (url.pathname === '/user') return [200, { login }];
    const path = url.pathname.replace('/repos/team/messages', '');
    if (path === url.pathname || !(isOwner || this.collaborators.has(login))) return [404, {}];
    const page = <T>(items: T[]) => {
      const [size, number] = [Number(url.searchParams.get('per_page')), Number(url.searchParams.get('page'))];
      return items.slice((number - 1) * size, number * size);
    };
    if (path === '') return [200, { private: this.isPrivate, owner: { login: this.owner, type: this.ownerType }, permissions: { admin: isOwner } }];
    if (path === '/issues' && method === 'GET') return [200, page(this.issues)];
    if (path === '/issues') {
      const issue = { number: this.issues.length + 1, title: body.title };
      this.issues.push(issue);
      return [201, issue];
    }
    const thread = /^\/issues\/(\d+)\/comments$/.exec(path);
    if (thread) {
      const issue = Number(thread[1]);
      if (method === 'GET') {
        const since = url.searchParams.get('since') ?? '';
        return [200, page(this.comments.filter((c) => c.issue === issue && c.updated_at >= since))];
      }
      const now = new Date().toISOString();
      const comment = { id: this.nextId++, issue, user: { login }, body: body.body, created_at: now, updated_at: now };
      this.comments.push(comment);
      return [201, comment];
    }
    const single = /^\/issues\/comments\/(\d+)$/.exec(path);
    if (single) {
      const comment = this.comments.find((c) => c.id === Number(single[1]));
      if (!comment) return [404, {}];
      if (comment.user.login !== login && !canWrite) return [403, {}];
      if (method === 'DELETE') {
        this.comments = this.comments.filter((c) => c !== comment);
        return [204, null];
      }
      Object.assign(comment, { body: body.body, updated_at: new Date().toISOString() });
      return [200, comment];
    }
    if (path === '/contents/team.json') {
      if (method === 'GET') return this.file ? [200, this.file] : [404, {}];
      if (!canWrite) return [403, {}];
      if (this.file && body.sha !== this.file.sha) return [409, {}];
      this.file = { sha: String(this.nextId++), content: body.content };
      return [200, {}];
    }
    const person = /^\/collaborators\/(.+)$/.exec(path);
    if (person) {
      if (!isOwner) return [403, {}];
      if (method === 'PUT') this.collaborators.add(person[1]!);
      else this.collaborators.delete(person[1]!);
      return [204, null];
    }
    return [404, {}];
  }
}
