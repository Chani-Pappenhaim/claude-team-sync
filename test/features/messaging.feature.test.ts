import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Watcher } from '../../src/app/watcher.ts';
import { computerOf, received, startTeam } from '../support/team.ts';

let team: Awaited<ReturnType<typeof startTeam>>;
beforeEach(async () => void (team = await startTeam()));
afterEach(() => team.github.stop());

describe('Feature: messages between teammates', () => {
  it('Given a team, When a member writes to everyone, Then all of them can read it', async () => {
    const sent = await team.rachel.messenger.send('message', ['all'], 'שיניתי את טבלת המשתמשים');
    for (const reader of [team.lea, team.sara]) {
      expect(await received(reader)).toMatchObject([
        { id: sent.id, authorName: 'רחל', text: 'שיניתי את טבלת המשתמשים', isPrivate: false, isAuthentic: true, kind: 'message' },
      ]);
    }
  });

  it('Given three teammates, When one writes to the two others by name, Then both can read it and it stays encrypted in the store', async () => {
    await team.rachel.messenger.send('question', ['לאה', '@sara'], 'סיימתן את ההתחברות?');
    expect(await received(team.lea)).toMatchObject([{ text: 'סיימתן את ההתחברות?', isPrivate: true, isAuthentic: true }]);
    expect(await received(team.sara)).toMatchObject([{ text: 'סיימתן את ההתחברות?', to: ['lea', 'sara'] }]);
    expect(JSON.stringify(team.github.comments)).not.toContain('סיימתן');
  });

  it('Given a private message, When someone else checks, Then she sees nothing, even as team lead', async () => {
    await team.rachel.messenger.send('message', ['שרה'], 'רק לך');
    expect(await received(team.lea)).toEqual([]);
    expect(team.rachel.messenger.messages()).toMatchObject([{ text: 'רק לך' }]);
  });

  it('Given a private question, When it is answered, Then the answer is private too', async () => {
    const question = await team.rachel.messenger.send('question', ['sara'], 'מוכן?');
    await team.sara.messenger.reply(question.id, 'כן');
    expect((await received(team.rachel)).at(-1)).toMatchObject({ kind: 'answer', text: 'כן', replyTo: question.id, to: ['rachel'], isPrivate: true });
    expect(await received(team.lea)).toEqual([]);
  });

  it('Given a public question, When it is answered, Then everyone gets the answer', async () => {
    const question = await team.rachel.messenger.send('question', ['all'], 'מי על ההתחברות?');
    await team.sara.messenger.reply(question.id, 'אני');
    expect((await received(team.lea)).at(-1)).toMatchObject({ text: 'אני', isPrivate: false });
  });

  it('Given two projects, When a message is sent in one, Then the other does not show it', async () => {
    const elsewhere = await computerOf(team.api, 'Sara', 'שרה', { id: 'github.com/team/other', name: 'other' });
    await team.rachel.messenger.send('message', ['all'], 'רק בפרויקט הזה');
    expect(await received(elsewhere)).toEqual([]);
  });

  it.each([
    [['נועה'], 'שלום', /No teammate called "נועה"/],
    [['rachel'], 'שלום', /other than yourself/],
    [['all'], ' \n ', /empty/],
    [['all'], 'א'.repeat(4001), /too long/],
  ])('Given a mistake in the request (%#), When sending, Then it is refused and nothing is stored', async (to, text, reason) => {
    const before = team.github.comments.length;
    await expect(team.rachel.messenger.send('message', to, text)).rejects.toThrow(reason);
    expect(team.github.comments).toHaveLength(before);
  });

  it('Given more than one page of messages, When syncing, Then all of them arrive in order', async () => {
    await team.rachel.messenger.send('message', ['all'], 'm');
    const first = team.github.comments.at(-1)!;
    for (let i = 1; i <= 100; i++) team.github.comments.push({ ...first, id: first.id + i });
    expect((await received(team.sara)).map((m) => m.id)).toEqual(Array.from({ length: 101 }, (_, i) => first.id + i));
  });
});

describe('Feature: noticing new messages', () => {
  it('Given an open conversation, When messages arrive, Then each is shown once', async () => {
    expect(team.sara.inbox.take('s1')).toEqual([]);
    await team.rachel.messenger.send('message', ['all'], 'א');
    await team.sara.messenger.sync();
    expect(team.sara.inbox.take('s1').map((m) => m.text)).toEqual(['א']);
    expect(team.sara.inbox.take('s1')).toEqual([]);
  });

  it('Given two open conversations, When a message arrives, Then both show it, and a later one does not repeat it', async () => {
    team.sara.inbox.take('s1');
    team.sara.inbox.take('s2');
    await team.rachel.messenger.send('message', ['all'], 'א');
    await team.sara.messenger.sync();
    expect(team.sara.inbox.take('s1')).toHaveLength(1);
    expect(team.sara.inbox.take('s2')).toHaveLength(1);
    expect(team.sara.inbox.take('s3')).toEqual([]);
  });

  it('Given a long history, When the first conversation opens, Then only the last ten are shown', async () => {
    for (let i = 0; i < 12; i++) await team.rachel.messenger.send('message', ['all'], `m${i}`);
    await team.sara.messenger.sync();
    expect(team.sara.inbox.take('s1').map((m) => m.text)).toEqual(Array.from({ length: 10 }, (_, i) => `m${i + 2}`));
  });

  it('Given my own message, When my conversation checks, Then it is not shown back to me', async () => {
    team.sara.inbox.take('s1');
    await team.sara.messenger.send('message', ['all'], 'שלי');
    expect(team.sara.inbox.take('s1')).toEqual([]);
  });

  it('Given two windows on one computer, When a message arrives, Then one notification appears, and none for status changes', async () => {
    const notify = vi.fn();
    const parts = { ...team.sara, login: 'sara' };
    const [first, second] = [new Watcher(parts, notify), new Watcher(parts, notify)];
    await first.check();
    await second.check();
    await team.rachel.messenger.setStatus('עובדת על התפריט');
    await team.rachel.messenger.send('message', ['שרה'], 'היי');
    await first.check();
    await second.check();
    await first.check();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]![0]).toMatchObject([{ text: 'היי' }]);
  });

  it('Given messages read before, When the window opens, Then old ones are not announced but missed ones are', async () => {
    await team.rachel.messenger.send('message', ['all'], 'ישן');
    await team.sara.messenger.sync();
    team.sara.inbox.take('s1');
    await team.rachel.messenger.send('message', ['all'], 'חדש');
    const notify = vi.fn();
    await new Watcher({ ...team.sara, login: 'sara' }, notify).check();
    expect(notify.mock.calls[0]![0].map((m: { text: string }) => m.text)).toEqual(['חדש']);
  });
});

describe('Feature: who is working on what', () => {
  it('Given several updates, When looking at the overview, Then the latest of each person is shown until cleared', async () => {
    await team.rachel.messenger.setStatus('א');
    await team.rachel.messenger.setStatus('ב');
    await team.sara.messenger.setStatus('ג');
    await team.lea.messenger.sync();
    expect(team.lea.inbox.overview().statuses.map((s) => s.text).sort()).toEqual(['ב', 'ג']);
    await team.rachel.messenger.setStatus('');
    await team.lea.messenger.sync();
    expect(team.lea.inbox.overview().statuses.map((s) => s.text)).toEqual(['ג']);
  });

  it('Given a status from over a week ago, When looking at the overview, Then it is not shown', async () => {
    await team.rachel.messenger.setStatus('ישן');
    await team.lea.messenger.sync();
    vi.useFakeTimers({ now: Date.now() + 8 * 24 * 60 * 60_000, toFake: ['Date'] });
    expect(team.lea.inbox.overview().statuses).toEqual([]);
    vi.useRealTimers();
  });
});
