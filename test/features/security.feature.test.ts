import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeCrypto } from '../../src/adapters/node-crypto.ts';
import { join } from '../../src/app/roster.ts';
import { computerOf, received, startTeam, temporaryFolder } from '../support/team.ts';
import { FileStore } from '../../src/adapters/file-store.ts';

let team: Awaited<ReturnType<typeof startTeam>>;
beforeEach(async () => void (team = await startTeam()));
afterEach(() => team.github.stop());

describe('Feature: messages can be trusted', () => {
  it('Given a sent message, When its text is changed on GitHub, Then readers see it is not authentic', async () => {
    await team.rachel.messenger.send('message', ['all'], 'למחוק את הענף הישן');
    team.github.comments.at(-1)!.body = team.github.comments.at(-1)!.body.replace('הישן', 'הראשי');
    expect(await received(team.sara)).toMatchObject([{ text: 'למחוק את הענף הראשי', isAuthentic: false }]);
  });

  it('Given a message by Rachel, When Sara copies it as her own, Then the copy is not authentic', async () => {
    await team.rachel.messenger.send('message', ['all'], 'מאושר');
    const original = team.github.comments.at(-1)!;
    team.github.comments.push({ ...original, id: original.id + 500, user: { login: 'Sara' } });
    expect(await received(team.lea)).toMatchObject([{ author: 'rachel', isAuthentic: true }, { author: 'sara', isAuthentic: false }]);
  });

  it('Given a private message, When it is copied under another author, Then it cannot be opened', async () => {
    await team.rachel.messenger.send('message', ['sara'], 'סוד');
    const original = team.github.comments.at(-1)!;
    team.github.comments.push({ ...original, id: original.id + 500, user: { login: 'Lea' } });
    expect((await received(team.sara)).map((m) => m.text)).toEqual(['סוד', null]);
  });

  it('Given comments that are not ours or are broken, When syncing, Then they are ignored', async () => {
    await team.rachel.messenger.send('message', ['all'], 'תקין');
    const good = team.github.comments.at(-1)!;
    for (const [i, body] of ['סתם תגובה', '<!-- team-sync {oops -->', '<!-- team-sync {"v":1} -->', '<!-- team-sync {'].entries()) {
      team.github.comments.push({ ...good, id: good.id + 1 + i, body });
    }
    expect((await received(team.sara)).map((m) => m.text)).toEqual(['תקין']);
  });

  it('Given a new computer, When its key differs, Then private sending stops until the change is confirmed', async () => {
    await computerOf(team.api, 'Sara', 'שרה');
    await team.rachel.roster.refresh();
    const before = team.github.comments.length;
    await expect(team.rachel.messenger.send('message', ['שרה'], 'סוד')).rejects.toThrow(/security key of שרה has changed/);
    expect(team.github.comments).toHaveLength(before);
    await team.rachel.roster.trustNewKey('שרה');
    await expect(team.rachel.messenger.send('message', ['שרה'], 'סוד')).resolves.toMatchObject({ isPrivate: true });
  });

  it('Given a changed key that was not confirmed, When a message arrives with it, Then it is not authentic, and earlier ones still are', async () => {
    await team.sara.messenger.send('message', ['all'], 'לפני');
    const replaced = await computerOf(team.api, 'Sara', 'שרה');
    await replaced.messenger.send('message', ['all'], 'אחרי');
    await team.rachel.roster.refresh();
    expect((await received(team.rachel)).map((m) => m.isAuthentic)).toEqual([true, false]);
    await team.rachel.roster.trustNewKey('sara');
    expect(team.rachel.messenger.messages().map((m) => m.isAuthentic)).toEqual([true, true]);
  });

  it('Given a public repository, When joining, Then it is refused before anything is stored', async () => {
    team.github.isPrivate = false;
    const before = team.github.comments.length;
    const context = { store: team.rachel.store, local: new FileStore(temporaryFolder()), crypto: nodeCrypto };
    await expect(join(context, 'team/messages', 'רחל')).rejects.toThrow(/public/);
    expect(team.github.comments).toHaveLength(before);
  });

  it('Given a repository that became public, When refreshing, Then the team is told to make it private', async () => {
    team.github.isPrivate = false;
    await expect(team.rachel.roster.refresh()).rejects.toThrow(/become public/);
  });
});
