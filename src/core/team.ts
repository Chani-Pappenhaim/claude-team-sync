import { UserError } from './errors.ts';
import { EVERYONE } from './message.ts';

export interface Member {
  login: string;
  name: string;
  encryptionKey: string;
  signingKey: string;
  isLead: boolean;
  /** The member's keys differ from the ones this computer trusts. */
  keyChanged: boolean;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function findMember(members: Member[], nameOrLogin: string): Member {
  const wanted = nameOrLogin.replace(/^@/, '');
  const byLogin = members.find((m) => same(m.login, wanted));
  if (byLogin) return byLogin;
  const byName = members.filter((m) => same(m.name, wanted));
  if (byName.length === 1) return byName[0]!;
  if (byName.length > 1) {
    throw new UserError(`More than one teammate is called "${wanted}". Use the GitHub login: ${byName.map((m) => m.login).join(', ')}.`);
  }
  throw new UserError(`No teammate called "${wanted}". Teammates: ${members.map((m) => `${m.name} (${m.login})`).join(', ') || 'none yet'}.`);
}

/** Turns names into logins. Any mention of everyone addresses the whole team. */
export function resolveRecipients(members: Member[], recipients: string[], sender: string): string[] {
  if (recipients.some((r) => same(r, EVERYONE))) return [EVERYONE];
  const logins = [...new Set(recipients.map((r) => findMember(members, r).login))].filter((l) => l !== sender);
  if (logins.length === 0) throw new UserError('Choose at least one teammate other than yourself.');
  return logins.sort();
}

export function requireLead(members: Member[], login: string, action: string): void {
  if (!members.find((m) => m.login === login)?.isLead) throw new UserError(`Only a team lead can ${action}.`);
}
