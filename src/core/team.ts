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

const EVERYONE_TAGS = /@(?:channel|here|everyone|subteam)(?![\p{L}\p{N}_])/u;

/** The teammates a text tags with @, or an empty list when it tags nobody or everybody. */
export function taggedIn(text: string, members: Member[]): Member[] {
  if (EVERYONE_TAGS.test(text)) return [];
  // The longest name is matched first, so that a full name does not also count for someone with a shorter one.
  const names = members.flatMap((member) => [member.name, member.handle, member.id].map((name) => ({ name, member }))).sort((a, b) => b.name.length - a.name.length);
  const found = new Set<Member>();
  // A Hebrew letter may come before the sign, as in "and" or "to". A Latin one means an address.
  for (const { index } of text.matchAll(/(?<![A-Za-z0-9_.])@/g)) {
    const rest = text.slice(index + 1);
    const match = names.find(({ name }) => rest.toLowerCase().startsWith(name.toLowerCase()) && !/^[\p{L}\p{N}_]/u.test(rest.slice(name.length)));
    // A name that two teammates share counts for both.
    if (match) for (const { member } of names.filter(({ name }) => same(name, match.name))) found.add(member);
  }
  return [...found];
}
