import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import { UserError } from '../core/errors.ts';
import { COPY_FINGERPRINT, joinPage, problemPage, welcomePage, type Welcome } from './join-pages.ts';
import { callSlack } from './slack-api.ts';
import { RETURN_PATH, RETURN_PORT, SCOPES } from './slack-app.ts';
import { connectionFrom, type Connection } from './slack-session.ts';

export interface SignInOptions<T extends Welcome> {
  site: string;
  clientId: string;
  /** Finishes joining with the new connection, while the browser waits for the result. */
  complete: (connection: Connection) => Promise<T>;
  port?: number;
  waitMs?: number;
  openBrowser?: (address: string) => void;
}

export const openWindowsBrowser = (address: string) => void execFile('rundll32', ['url.dll,FileProtocolHandler', address], () => {});

export function show(response: ServerResponse, html: string): void {
  response.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; script-src '${COPY_FINGERPRINT}'; frame-ancestors 'none'; base-uri 'none'`,
    // Hides the private address from Slack. Hiding it from ourselves too would make browsers send our own forms without an origin.
    'referrer-policy': 'same-origin',
    'cache-control': 'no-store',
    connection: 'close',
  }).end(html);
}

export interface SignInRequest {
  /** The Slack page in which the person approves. */
  address: string;
  state: string;
  exchange: (code: string) => Promise<Connection>;
}

/** Prepares one approval in Slack. No secret of the app is needed. */
export function prepareSignIn(site: string, port: number, clientId: string): SignInRequest {
  const redirect = `http://localhost:${port}${RETURN_PATH}`;
  const verifier = randomBytes(48).toString('base64url');
  const state = randomBytes(24).toString('base64url');
  const address = `${site}/oauth/v2/authorize?${new URLSearchParams({
    client_id: clientId,
    scope: '',
    user_scope: SCOPES.join(','),
    redirect_uri: redirect,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  })}`;
  const exchange = async (code: string) => {
    const params = { client_id: clientId, code, code_verifier: verifier, redirect_uri: redirect, grant_type: 'authorization_code' };
    return connectionFrom(clientId, await callSlack({ site, method: 'oauth.v2.access', params }));
  };
  return { address, state, exchange };
}

/** Guides the person through joining in her own browser. */
export function signInToSlack<T extends Welcome>(options: SignInOptions<T>): Promise<T> {
  const { site, clientId, complete, port = RETURN_PORT, waitMs = 4 * 60_000, openBrowser = openWindowsBrowser } = options;
  const { address, state, exchange } = prepareSignIn(site, port, clientId);
  const finish = async (code: string) => complete(await exchange(code));

  return new Promise((resolve, reject) => {
    let isAnswered = false;
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      if (url.pathname === '/' && !isAnswered) return show(response, joinPage(address));
      if (url.pathname !== RETURN_PATH || url.searchParams.get('state') !== state || isAnswered) return void response.writeHead(404).end();
      isAnswered = true;
      stop();
      const code = url.searchParams.get('code');
      if (!code) {
        show(response, problemPage(true));
        return reject(new UserError('The connection was not approved in the browser.'));
      }
      finish(code).then(
        (welcome) => {
          show(response, welcomePage(welcome));
          resolve(welcome);
        },
        (error: unknown) => {
          show(response, problemPage(false));
          reject(error);
        },
      );
    });
    const timer = setTimeout(() => {
      stop();
      reject(new UserError('Nobody approved the connection in the browser in time. Run setup again when ready.'));
    }, waitMs);
    const stop = () => {
      clearTimeout(timer);
      server.close();
    };
    server.on('error', () => {
      clearTimeout(timer);
      reject(new UserError('A join page is already open on this computer. Finish there, or wait a few minutes and try again.'));
    });
    server.listen(port, 'localhost', () => openBrowser(`http://localhost:${port}/`));
  });
}
