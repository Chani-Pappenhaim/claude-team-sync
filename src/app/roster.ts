import { UserError } from '../core/errors.ts';
import { decodeRegistration, encodeBody, type StoredEntry } from '../core/message.ts';
import { findMember, requireLead, type Member } from '../core/team.ts';
import type { Cryptography, Keys, LocalStore, Settings, TeamStore } from './ports.ts';

const ROSTER = 'roster';
const TRUST = 'trusted-keys';
const FRESH_MS = 5 * 60_000;

interface Snapshot {
  repository: string;
  fetchedAt: number;
  entries: StoredEntry[];
  leads: string[];
}

type TrustedKeys = Record<string, { encryptionKey: string; signingKeys: string[] }>;

export interface RosterContext {
  store: TeamStore;
  local: LocalStore;
  crypto: Cryptography;
}

/** Joins the team on this computer, creating keys on first use. */
export async function join({ store, local, crypto }: RosterContext, repository: string, name: string): Promise<Settings> {
  const [login, info] = [await store.whoAmI(), await store.info()];
  if (!info.isPrivate) throw new UserError('This repository is public, so anyone could read the messages. Use a private repository.');
  const keys = local.read<Keys>('keys') ?? crypto.createKeys();
  local.write('keys', keys);
  const own = (await store.registrations()).find((e) => e.author === login && decodeRegistration(e.body));
  const details = { v: 1, type: 'member', name, encryptionKey: keys.encryption.publicKey, signingKey: keys.signing.publicKey } as const;
  await store.register(encodeBody(details, `${name} joined the team.`), own?.id);
  if (!info.personalOwner && info.canManage && (await store.leads()) === null) await store.saveLeads([login]);
  const settings = { repository, login, name };
  local.write('settings', settings);
  await new Roster({ store, local, crypto }, settings).refresh();
  return settings;
}

/** Knows who is on the team, who leads it and which keys are trusted. */
export class Roster {
  private readonly context: RosterContext;
  private readonly settings: Settings;

  constructor(context: RosterContext, settings: Settings) {
    this.context = context;
    this.settings = settings;
  }

  /** Members as last seen, without contacting the shared store. */
  known(): Member[] {
    const snapshot = this.snapshot();
    return snapshot ? this.toMembers(snapshot) : [];
  }

  async members(): Promise<Member[]> {
    const snapshot = this.snapshot();
    return snapshot && Date.now() - snapshot.fetchedAt < FRESH_MS ? this.toMembers(snapshot) : this.refresh();
  }

  async refresh(): Promise<Member[]> {
    const { store, local } = this.context;
    const [entries, leads, info] = await Promise.all([store.registrations(), store.leads(), store.info()]);
    if (!info.isPrivate) throw new UserError('The messages repository has become public. Make it private again before continuing.');
    const snapshot: Snapshot = {
      repository: this.settings.repository,
      fetchedAt: Date.now(),
      entries,
      leads: [...(leads ?? []), ...(info.personalOwner ? [info.personalOwner] : [])],
    };
    local.write(ROSTER, snapshot);
    this.trustNewcomers(this.toMembers(snapshot));
    return this.toMembers(snapshot);
  }

  /** Every key that has been trusted for this person, including earlier ones. */
  signingKeys(login: string): string[] {
    return this.trusted()[login]?.signingKeys ?? [];
  }

  async trustNewKey(nameOrLogin: string): Promise<Member> {
    const member = findMember(await this.refresh(), nameOrLogin);
    const trusted = this.trusted();
    const earlier = trusted[member.login]?.signingKeys ?? [];
    trusted[member.login] = { encryptionKey: member.encryptionKey, signingKeys: [...new Set([...earlier, member.signingKey])] };
    this.context.local.write(TRUST, trusted);
    return { ...member, keyChanged: false };
  }

  async setLead(nameOrLogin: string, isLead: boolean): Promise<Member> {
    const members = await this.refresh();
    requireLead(members, this.settings.login, 'change roles');
    const member = findMember(members, nameOrLogin);
    const info = await this.context.store.info();
    if (!isLead && member.login === info.personalOwner) throw new UserError('The owner of the messages repository always stays a team lead.');
    const others = members.filter((m) => m.isLead && m.login !== member.login).map((m) => m.login);
    const leads = isLead ? [...others, member.login] : others;
    if (leads.length === 0) throw new UserError('The team needs at least one lead.');
    await this.context.store.saveLeads(leads.sort());
    await this.refresh();
    return { ...member, isLead };
  }

  async invite(login: string): Promise<void> {
    requireLead(await this.refresh(), this.settings.login, 'add teammates');
    await this.context.store.addPerson(login);
  }

  async dismiss(nameOrLogin: string): Promise<Member> {
    const members = await this.refresh();
    requireLead(members, this.settings.login, 'remove teammates');
    const member = findMember(members, nameOrLogin);
    if (member.login === this.settings.login) throw new UserError('You cannot remove yourself from the team.');
    if (member.isLead) await this.setLead(member.login, false);
    await this.context.store.removePerson(member.login);
    for (const entry of this.snapshot()!.entries.filter((e) => e.author === member.login)) await this.context.store.remove(entry.id);
    await this.refresh();
    return member;
  }

  private snapshot(): Snapshot | null {
    const snapshot = this.context.local.read<Snapshot>(ROSTER);
    return snapshot?.repository === this.settings.repository ? snapshot : null;
  }

  private trusted(): TrustedKeys {
    return this.context.local.read<TrustedKeys>(TRUST) ?? {};
  }

  private trustNewcomers(members: Member[]): void {
    const trusted = this.trusted();
    const newcomers = members.filter((m) => !trusted[m.login] || m.login === this.settings.login);
    for (const m of newcomers) {
      const earlier = trusted[m.login]?.signingKeys ?? [];
      trusted[m.login] = { encryptionKey: m.encryptionKey, signingKeys: [...new Set([...earlier, m.signingKey])] };
    }
    if (newcomers.length > 0) this.context.local.write(TRUST, trusted);
  }

  private toMembers({ entries, leads }: Snapshot): Member[] {
    const trusted = this.trusted();
    const members = new Map<string, Member>();
    for (const entry of entries) {
      const details = decodeRegistration(entry.body)?.details;
      if (!details || members.has(entry.author)) continue;
      const known = trusted[entry.author];
      members.set(entry.author, {
        login: entry.author,
        name: details.name,
        encryptionKey: details.encryptionKey,
        signingKey: details.signingKey,
        isLead: leads.includes(entry.author),
        keyChanged: !!known && (known.encryptionKey !== details.encryptionKey || !known.signingKeys.includes(details.signingKey)),
      });
    }
    return [...members.values()];
  }
}
