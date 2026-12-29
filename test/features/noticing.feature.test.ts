import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Watcher } from '../../src/app/watcher.ts';
import { computerOf, received, startTeam, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => void (team = await startTeam()));
afterEach(async () => {
  vi.useRealTimers();
  await team.slack.stop();
});
const later = (ms: number) => vi.useFakeTimers({ now: Date.now() + ms, toFake: ['Date'] });

describe('Feature: noticing new messages', () => {
  const texts = (messages: { text: string }[]) => messages.map((m) => m.text);

  it('Given an open conversation, When messages arrive, Then each is shown once', async () => {
    expect(team.sara.inbox.take('s1')).toEqual([]);
    await team.rachel.messenger.send('message', ['all'], 'א');
    await team.sara.messenger.sync();
    expect(texts(team.sara.inbox.take('s1'))).toEqual(['א']);
    expect(team.sara.inbox.take('s1')).toEqual([]);
  });

  it('Given a private message that is fetched after a later public one, When checking again, Then it is still shown', async () => {
    team.sara.inbox.take('s1');
    await team.rachel.messenger.send('message', ['sara'], 'פרטי');
    await team.rachel.messenger.send('message', ['all'], 'כללי');
    await team.sara.messenger.sync({ rooms: 0 });
    expect(texts(team.sara.inbox.take('s1'))).toEqual(['כללי']);
    await team.sara.messenger.sync();
    expect(texts(team.sara.inbox.take('s1'))).toEqual(['פרטי']);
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
    for (let i = 0; i < 12; i++) team.slack.type(team.slack.channel, 'URACHEL', `m${i}`);
    await team.sara.messenger.sync();
    expect(texts(team.sara.inbox.take('s1'))).toEqual(Array.from({ length: 10 }, (_, i) => `m${i + 2}`));
  });

  it('Given my own message, When my conversation checks, Then it is not shown back to me', async () => {
    team.sara.inbox.take('s1');
    await team.sara.messenger.send('message', ['all'], 'שלי');
    expect(team.sara.inbox.take('s1')).toEqual([]);
  });

  it('Given two windows on one computer, When messages arrive, Then each is announced once, and mine and status changes are not', async () => {
    team.sara.inbox.take('s1');
    const notify = vi.fn();
    const [first, second] = [new Watcher(team.sara, {}, notify), new Watcher(team.sara, {}, notify)];
    await first.check();
    await second.check();
    await team.rachel.messenger.setStatus('תפריט');
    await team.sara.messenger.send('message', ['all'], 'שלי');
    await team.rachel.messenger.send('message', ['שרה'], 'היי');
    for (const watcher of [first, second, first]) await watcher.check();
    expect(notify.mock.calls.map(([m]) => texts(m))).toEqual([['היי']]);
  });

  it('Given a first use, When the watcher starts, Then history is not announced but later messages are', async () => {
    await team.rachel.messenger.send('message', ['all'], 'ישן');
    const notify = vi.fn();
    const watcher = new Watcher(team.sara, {}, notify);
    await watcher.check();
    expect(notify).not.toHaveBeenCalled();
    await team.rachel.messenger.send('message', ['all'], 'חדש');
    await watcher.check();
    expect(notify.mock.calls.map(([m]) => texts(m))).toEqual([['חדש']]);
  });

  it('Given messages missed while closed, When the window opens, Then only they are announced', async () => {
    await team.rachel.messenger.send('message', ['all'], 'ישן');
    await team.sara.messenger.sync();
    team.sara.inbox.take('s1');
    await team.rachel.messenger.send('message', ['all'], 'חדש');
    const notify = vi.fn();
    await new Watcher(team.sara, {}, notify).check();
    expect(notify.mock.calls.map(([m]) => texts(m))).toEqual([['חדש']]);
  });
});

describe('Feature: staying within the limits of Slack', () => {
  const asked = () => team.slack.callsTo('conversations.history').filter((c) => c.user === 'USARA').map((c) => c.params.channel);

  it('Given several private channels, When checking one per round, Then all of them get their turn', async () => {
    await team.lea.messenger.send('message', ['sara'], 'א');
    await team.rachel.messenger.send('message', ['sara'], 'ב');
    const rooms = [team.slack.room('USARA', 'ULEA').id, team.slack.room('USARA', 'URACHEL').id];
    for (const wait of [0, 20_000, 40_000]) {
      later(wait);
      await team.sara.messenger.sync({ olderThanMs: 12_000, rooms: 1 });
      vi.useRealTimers();
    }
    const channel = team.slack.channel.id;
    expect(asked().filter((id) => id === channel)).toHaveLength(3);
    expect(new Set(asked().filter((id) => id !== channel).slice(0, 2))).toEqual(new Set(rooms));
  });

  it('Given a second window, When it checks right after the first, Then Slack is not asked again', async () => {
    await team.sara.messenger.sync({ olderThanMs: 12_000 });
    const before = team.slack.calls.length;
    await computerOf(team.site, 'USARA', undefined, team.sara.folder).messenger.sync({ olderThanMs: 12_000 });
    expect(team.slack.calls).toHaveLength(before);
  });

  it('Given Slack asks to slow down, When checking again too early, Then it waits, while sending still works', async () => {
    team.slack.refuseNext.set('conversations.history', 'ratelimited');
    await expect(team.sara.messenger.sync()).rejects.toThrow('slow down');
    const before = asked().length;
    await expect(team.sara.messenger.sync()).rejects.toThrow('slow down');
    expect(asked()).toHaveLength(before);
    await expect(team.sara.messenger.send('message', ['all'], 'x')).resolves.toBeTruthy();
    later(31_000);
    await expect(team.sara.messenger.sync()).resolves.toBeUndefined();
  });

  it('Given more news than one request brings, When syncing, Then earlier messages stay in the local copy', async () => {
    team.slack.type(team.slack.channel, 'URACHEL', 'ראשונה');
    await team.sara.messenger.sync();
    for (let i = 0; i < 100; i++) team.slack.type(team.slack.channel, 'URACHEL', `m${i}`);
    const messages = await received(team.sara);
    expect(messages).toHaveLength(101);
    expect(messages[0]!.text).toBe('ראשונה');
  });

  it('Given many busy threads, When syncing, Then a few are brought each round until none is missing', async () => {
    for (let i = 0; i < 7; i++) {
      const { ts } = team.slack.type(team.slack.channel, 'URACHEL', `q${i}`);
      team.slack.type(team.slack.channel, 'ULEA', `a${i}`, { thread_ts: ts });
    }
    expect(await received(team.sara)).toHaveLength(12);
    expect(await received(team.sara)).toHaveLength(14);
  });

  it('Given an answer in a thread, When it is edited, Then teammates see the new text within minutes', async () => {
    const question = await team.rachel.messenger.send('question', ['all'], 'מתי?');
    const answer = await team.lea.messenger.reply(question.id, 'מחר');
    await team.sara.messenger.sync();
    await team.lea.messenger.edit(answer.id, 'מחרתיים');
    const asked = team.slack.callsTo('conversations.replies').length;
    await team.sara.messenger.sync();
    expect(team.slack.callsTo('conversations.replies')).toHaveLength(asked);
    later(5 * 60_000);
    expect((await received(team.sara)).map((m) => m.text)).toEqual(['מתי?', 'מחרתיים']);
  });

  it.each([[13, true], [15, false]])('Given a message from %i days ago, When it is answered, Then a thread is used: %s', async (days, isThread) => {
    const question = await team.rachel.messenger.send('question', ['all'], 'מתי?');
    await team.lea.messenger.sync();
    later(days * 24 * 60 * 60_000);
    await team.lea.messenger.reply(question.id, 'מחר');
    expect(team.slack.channel.messages.at(-1)!.thread_ts !== undefined).toBe(isThread);
    expect((await received(team.rachel)).at(-1)).toMatchObject({ text: 'מחר', replyTo: question.id });
  });
});

describe('Feature: who is working on what', () => {
  it('Given a status followed by other messages, When looking at the overview, Then the status is still shown, and only it', async () => {
    await team.rachel.messenger.setStatus('תפריט');
    await team.rachel.messenger.send('message', ['all'], 'סתם');
    await team.sara.messenger.send('message', ['all'], 'בלי סטטוס');
    await team.lea.messenger.sync();
    expect(team.lea.inbox.overview().statuses.map((s) => s.text)).toEqual(['תפריט']);
  });

  it('Given several updates, When looking at the overview, Then the latest of each person is shown until cleared', async () => {
    await team.rachel.messenger.setStatus('א');
    await team.rachel.messenger.setStatus('ב');
    await team.sara.messenger.setStatus('ג');
    await team.lea.messenger.sync();
    expect(team.lea.inbox.overview().statuses.map((s) => s.text)).toEqual(['ב', 'ג']);
    await team.rachel.messenger.setStatus(' ');
    await team.lea.messenger.sync();
    expect(team.lea.inbox.overview().statuses.map((s) => s.text)).toEqual(['ג']);
  });

  it('Given a status from over a week ago, When looking at the overview, Then it is not shown', async () => {
    await team.rachel.messenger.setStatus('ישן');
    await team.lea.messenger.sync();
    later(8 * 24 * 60 * 60_000);
    expect(team.lea.inbox.overview().statuses).toEqual([]);
  });

  it('Given many notices, When looking at the overview, Then only the last three are shown', async () => {
    for (const text of ['1', '2', '3', '4']) await team.lea.messenger.send('notice', ['all'], text);
    await team.sara.messenger.sync();
    expect(team.sara.inbox.overview().notices.map((n) => n.text)).toEqual(['2', '3', '4']);
  });
});
