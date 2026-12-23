import { UserError } from './errors.ts';
import { EVERYONE } from './message.ts';

export interface Person {
  id: string;
  /** The unique username in the chat app. */
  handle: string;
  name: string;
}

export interface Member extends Person {
  isLead: boolean;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function findPerson<T extends Person>(people: T[], nameOrHandle: string, missing: (wanted: string) => string): T {
  const wanted = nameOrHandle.trim().replace(/^@/, '');
  const exact = people.find((p) => same(p.id, wanted)) ?? people.find((p) => same(p.handle, wanted));
  if (exact) return exact;
  const byName = people.filter((p) => same(p.name, wanted));
  if (byName.length === 1) return byName[0]!;
  if (byName.length > 1) {
    throw new UserError(`More than one person is called "${wanted}". Use the Slack username: ${byName.map((p) => p.handle).join(', ')}.`);
  }
  throw new UserError(missing(wanted));
}

export function findMember(members: Member[], nameOrHandle: string): Member {
  return findPerson(members, nameOrHandle, (wanted) =>
    `No teammate called "${wanted}". Teammates: ${members.map((m) => `${m.name} (${m.handle})`).join(', ') || 'none yet'}.`);
}

/** Turns names into ids. Any mention of everyone addresses the whole team. */
export function resolveRecipients(members: Member[], recipients: string[], sender: string): string[] {
  if (recipients.some((r) => same(r, EVERYONE))) return [EVERYONE];
  const ids = [...new Set(recipients.map((r) => findMember(members, r).id))].filter((id) => id !== sender);
  if (ids.length === 0) throw new UserError('Choose at least one teammate other than yourself.');
  return ids.sort();
}

export function requireLead(members: Member[], id: string, action: string): void {
  if (!members.find((m) => m.id === id)?.isLead) throw new UserError(`Only a team lead can ${action}.`);
}
