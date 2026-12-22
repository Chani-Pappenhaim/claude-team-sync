import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import { nodeCrypto } from '../../src/adapters/node-crypto.ts';
import { join } from '../../src/app/roster.ts';
import { Watcher } from '../../src/app/watcher.ts';
import { decodeRegistration, encodeBody } from '../../src/core/message.ts';
import { computerOf, received, startTeam, temporaryFolder } from '../support/team.ts';

let team: Awaited<ReturnType<typeof startTeam>>;
beforeEach(async () => void (team = await startTeam()));
afterEach(async () => {
  vi.useRealTimers();
  await team.github.stop();
});
const later = (ms: number) => vi.useFakeTimers({ now: Date.now() + ms, toFake: ['Date'] });

describe('Feature: joining safely', () => {
  it('Given a public repository, When a newcomer joins, Then no registration of hers is stored', async () => {
    team.github.isPrivate = false;
    team.github.collaborators.add('Noa');
    await expect(computerOf(team.api, 'Noa', 'נועה')).rejects.toThrow(/This repository is public/);
    expect(team.github.comments.some((c) => c.user.login === 'Noa')).toBe(false);
  });

  it('Given a member, When she joins again with another name, Then her name changes and she appears once', async () => {
    await join({ store: team.sara.store, local: team.sara.local, crypto: nodeCrypto }, 'team/messages', 'שרה כ');
    const members = await team.lea.roster.refresh();
    expect(members.filter((m) => m.login === 'sara')).toMatchObject([{ name: 'שרה כ', keyChanged: false }]);
  });

  it.each(['encryptionKey', 'signingKey'] as const)('Given a registration, When only its %s is replaced on GitHub, Then private sending stops', async (part) => {
    const entry = team.github.comments.find((c) => c.user.login === 'Sara')!;
    const other = nodeCrypto.createKeys();
    const replaced = part === 'encryptionKey' ? other.encryption.publicKey : other.signing.publicKey;
    entry.body = encodeBody({ ...decodeRegistration(entry.body)!.details, [part]: replaced }, '');
    await team.rachel.roster.refresh();
    await expect(team.rachel.messenger.send('message', ['sara'], 'סוד')).rejects.toThrow(/has changed/);
  });

  it('Given an extra registration by the same person, When listing members, Then the first one counts', async () => {
    const entry = team.github.comments.find((c) => c.user.login === 'Sara')!;
    team.github.comments.push({ ...entry, id: 99_999, body: encodeBody({ ...decodeRegistration(entry.body)!.details, name: 'אחרת' }, '') });
    team.github.comments.push({ ...entry, id: 99_998, user: { login: 'Dan' }, body: 'סתם תגובה' });
    expect((await team.lea.roster.refresh()).map((m) => m.name)).toEqual(['לאה', 'רחל', 'שרה']);
  });

  it('Given missing keys, When reading, Then the person is told to run setup again', async () => {
    await team.rachel.messenger.send('message', ['sara'], 'סוד');
    team.sara.local.write('keys', null);
    await expect(received(team.sara)).rejects.toThrow(/keys are missing/);
  });
});

describe('Feature: leads in an organization', () => {
  it('Given chosen leads, When the owner sets up again, Then the choice is kept', async () => {
    const own = await startTeam('Organization');
    await own.lea.roster.setLead('rachel', true);
    await join({ store: own.lea.store, local: new FileStore(temporaryFolder()), crypto: nodeCrypto }, 'team/messages', 'לאה');
    expect((await own.sara.roster.refresh()).filter((m) => m.isLead).map((m) => m.login)).toEqual(['lea', 'rachel']);
    await own.lea.roster.dismiss('rachel');
    expect(await own.lea.store.leads()).toEqual(['lea']);
    await own.github.stop();
  });

  it('Given a personal repository, When it is set up, Then no leads file is needed and the owner cannot be demoted', async () => {
    expect(team.github.file).toBeNull();
    await expect(team.lea.roster.setLead('lea', false)).rejects.toThrow(/owner of the messages repository/);
  });
});

describe('Feature: staying up to date', () => {
  it('Given a recent check, When asked again, Then GitHub is contacted only once the copy is old', async () => {
    await team.sara.messenger.sync();
    await team.sara.roster.members();
    const before = team.github.requests.length;
    await team.sara.messenger.syncIfOlderThan(60_000);
    await team.sara.roster.members();
    expect(team.github.requests).toHaveLength(before);
    later(10 * 60_000);
    await team.sara.messenger.syncIfOlderThan(60_000);
    const afterMessages = team.github.requests.length;
    expect(afterMessages).toBeGreaterThan(before);
    await team.sara.roster.members();
    expect(team.github.requests.length).toBeGreaterThan(afterMessages);
  });

  it('Given earlier messages, When syncing, Then only the changes are requested', async () => {
    const sent = await team.rachel.messenger.send('message', ['all'], 'א');
    await team.sara.messenger.sync();
    await team.sara.messenger.sync();
    expect(decodeURIComponent(team.github.requests.at(-1)!)).toContain(`since=${sent.sentAt}`);
  });

  it('Given a deleted message, When the watcher makes a full round, Then it disappears here too', async () => {
    const watcher = new Watcher({ ...team.sara, login: 'sara' }, () => {});
    await watcher.check();
    const sent = await team.rachel.messenger.send('message', ['all'], 'א');
    await watcher.check();
    await team.rachel.messenger.remove(sent.id);
    await watcher.check();
    expect(team.sara.messenger.messages()).toHaveLength(1);
    for (let i = 0; i < 18; i++) await watcher.check();
    expect(team.sara.messenger.messages()).toHaveLength(0);
  });

  it('Given a first use, When the watcher starts, Then history is not announced', async () => {
    await team.rachel.messenger.send('message', ['all'], 'ישן');
    const notify = vi.fn();
    await new Watcher({ ...team.sara, login: 'sara' }, notify).check();
    expect(notify).not.toHaveBeenCalled();
  });

  it('Given my own message, When the watcher checks, Then I am not notified about it', async () => {
    const notify = vi.fn();
    const watcher = new Watcher({ ...team.sara, login: 'sara' }, notify);
    await watcher.check();
    await team.sara.messenger.send('message', ['all'], 'שלי');
    await watcher.check();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('Feature: reliable overview and answers', () => {
  it('Given a status or notice altered on GitHub, When looking at the overview, Then it is left out', async () => {
    await team.rachel.messenger.setStatus('אמיתי');
    team.github.comments.at(-1)!.body += '!';
    await team.lea.messenger.send('notice', ['all'], 'הודעה');
    team.github.comments.at(-1)!.body += '!';
    await team.sara.messenger.sync();
    expect(team.sara.inbox.overview()).toEqual({ statuses: [], notices: [] });
  });

  it('Given many notices and messages, When looking at the overview, Then only the last three notices are shown', async () => {
    for (const text of ['1', '2', '3', '4']) await team.lea.messenger.send('notice', ['all'], text);
    await team.lea.messenger.send('message', ['all'], 'רגילה');
    await team.sara.messenger.sync();
    expect(team.sara.inbox.overview().notices.map((n) => n.text)).toEqual(['2', '3', '4']);
    expect(team.sara.inbox.overview().statuses).toEqual([]);
  });

  it('Given a private message to two, When one answers, Then the sender and the other one get it', async () => {
    const sent = await team.lea.messenger.send('message', ['rachel', 'sara'], 'מתי?');
    expect((await team.rachel.messenger.reply(sent.id, 'מחר')).to).toEqual(['lea', 'sara']);
  });

  it('Given an unknown number, When answering, Then the person is told', async () => {
    await expect(team.rachel.messenger.reply(5, 'x')).rejects.toThrow('There is no message number 5');
  });

  it('Given a text of exactly the allowed length, When sending, Then it is accepted', async () => {
    await expect(team.rachel.messenger.send('message', ['all'], 'א'.repeat(4000))).resolves.toBeTruthy();
  });

  it('Given a person who left, When reading her old message, Then her login is shown', async () => {
    await team.sara.messenger.send('message', ['all'], 'שלום');
    team.github.collaborators.add('sara');
    await team.lea.roster.dismiss('sara');
    expect(await received(team.lea)).toMatchObject([{ authorName: 'sara', isAuthentic: true }]);
  });

  it('Given a member, When refused, Then the refusal names the action', async () => {
    await expect(team.rachel.messenger.send('task', ['all'], 'x')).rejects.toThrow('assign tasks');
    await expect(team.rachel.messenger.send('notice', ['all'], 'x')).rejects.toThrow('pin a notice');
  });
});
