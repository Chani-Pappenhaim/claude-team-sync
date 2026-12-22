import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodeBody, decodeEnvelope, signedContent } from '../../src/core/message.ts';
import { nodeCrypto } from '../../src/adapters/node-crypto.ts';
import type { Keys } from '../../src/app/ports.ts';
import { project, received, startTeam } from '../support/team.ts';

describe.each(['User', 'Organization'] as const)('Feature: team roles in a repository owned by: %s', (ownerType) => {
  let team: Awaited<ReturnType<typeof startTeam>>;
  beforeEach(async () => void (team = await startTeam(ownerType)));
  afterEach(() => team.github.stop());

  it('Given a new team, When it is set up, Then only the owner leads', () => {
    expect(team.sara.roster.known().map((m) => [m.login, m.isLead])).toEqual([['lea', true], ['rachel', false], ['sara', false]]);
  });

  it('Given a lead, When she assigns a task or pins a notice, Then teammates get it as such', async () => {
    await team.lea.messenger.send('task', ['רחל', 'שרה'], 'לסיים את הטפסים');
    await team.lea.messenger.send('notice', ['all'], 'מיזוג ביום חמישי');
    expect((await received(team.rachel)).map((m) => m.kind)).toEqual(['task', 'notice']);
    expect(team.rachel.inbox.overview().notices.map((n) => n.text)).toEqual(['מיזוג ביום חמישי']);
  });

  it.each(['task', 'notice'] as const)('Given a member, When she tries to send a %s, Then it is refused', async (kind) => {
    await expect(team.rachel.messenger.send(kind, ['all'], 'x')).rejects.toThrow(/Only a team lead/);
  });

  it('Given a member who bypasses her own tool, When a forged notice arrives, Then others see a regular message', async () => {
    const keys = team.rachel.local.read<Keys>('keys')!;
    const envelope = { v: 1 as const, type: 'message' as const, kind: 'notice' as const, project: project.id, to: ['all'], sentAt: 'now' };
    const signature = nodeCrypto.sign(signedContent('rachel', envelope, 'הודעה'), keys.signing.privateKey);
    const body = encodeBody({ ...envelope, signature }, 'הודעה');
    expect(decodeEnvelope(body)).not.toBeNull();
    await team.rachel.store.append(project.id, body);
    expect(await received(team.sara)).toMatchObject([{ kind: 'message', isAuthentic: true }]);
    expect(team.sara.inbox.overview().notices).toEqual([]);
  });

  it('Given messages, When deleting, Then a member may delete only her own and a lead may delete any', async () => {
    const [first, second] = [await team.rachel.messenger.send('message', ['all'], '1'), await team.rachel.messenger.send('message', ['all'], '2')];
    await expect(team.sara.messenger.remove(first.id)).rejects.toThrow(/Only a team lead/);
    await team.rachel.messenger.remove(first.id);
    await team.lea.messenger.remove(second.id);
    await team.sara.messenger.sync(true);
    expect(team.sara.messenger.messages()).toEqual([]);
    expect(team.rachel.messenger.messages()).toMatchObject([{ id: second.id }]);
  });

  it('Given a member, When she tries to manage the team, Then every action is refused', async () => {
    await expect(team.rachel.roster.invite('noa')).rejects.toThrow(/Only a team lead/);
    await expect(team.rachel.roster.dismiss('sara')).rejects.toThrow(/Only a team lead/);
    await expect(team.rachel.roster.setLead('rachel', true)).rejects.toThrow(/Only a team lead/);
    expect(team.github.collaborators).toEqual(new Set(['Rachel', 'Sara']));
  });

  it('Given a lead, When she promotes and later demotes a member, Then the role follows', async () => {
    await team.lea.roster.setLead('רחל', true);
    await expect(team.rachel.messenger.send('notice', ['all'], 'x')).resolves.toMatchObject({ kind: 'notice' });
    await team.lea.roster.setLead('רחל', false);
    await expect(team.rachel.messenger.send('notice', ['all'], 'x')).rejects.toThrow(/Only a team lead/);
  });

  it('Given the only lead, When she steps down or removes herself, Then it is refused', async () => {
    await expect(team.lea.roster.setLead('lea', false)).rejects.toThrow(/stays a team lead|at least one lead/);
    await expect(team.lea.roster.dismiss('lea')).rejects.toThrow(/cannot remove yourself/);
  });

  it('Given a lead, When she adds and removes people, Then access and the member list follow', async () => {
    await team.lea.roster.invite('Noa');
    expect(team.github.collaborators.has('Noa')).toBe(true);
    team.github.collaborators.add('sara');
    await team.lea.roster.dismiss('שרה');
    expect(team.github.collaborators.has('sara')).toBe(false);
    expect(team.lea.roster.known().map((m) => m.login)).toEqual(['lea', 'rachel']);
  });
});
