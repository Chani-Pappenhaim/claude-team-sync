import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Approvals, display, hearUser, type Draft } from '../../src/app/approvals.ts';
import { project, received, startTeam, type Computer, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => void (team = await startTeam()));
afterEach(async () => {
  vi.useRealTimers();
  await team.slack.stop();
});
const approvalsOf = ({ local, roster, messenger }: Computer) => new Approvals({ local, project, roster, messenger });
const draft: Draft = { kind: 'message', to: ['רחל'], text: 'סיימתי' };

describe('Feature: approving before sending', () => {
  it('Given a message to everyone, When it is shown, Then the names of all who will see it are there', async () => {
    expect(await approvalsOf(team.lea).show({ kind: 'notice', to: ['all'], text: 'מיזוג\nאל: אף אחת' })).toBe(
      'לשלוח ל-Slack? פרויקט app\nאל: כל הצוות: לאה, רחל, שרה\nסוג: הודעה נעוצה\nנוסח: מיזוג\nאל: אף אחת');
    expect(await approvalsOf(team.lea).show({ kind: 'status', to: ['all'], text: '' })).toContain('(מחיקת הסטטוס)');
  });

  it('Given an answer, When it is shown, Then it names those who saw the question', async () => {
    await team.lea.messenger.send('question', ['רחל', 'שרה'], 'פרטי?');
    const [question] = await received(team.rachel);
    expect(await approvalsOf(team.rachel).show({ kind: 'answer', to: [], text: 'כן', replyTo: question!.id })).toContain('אל: לאה, שרה (ערוץ פרטי, רק לכן)');
    const open = await team.lea.messenger.send('question', ['all'], 'לכולן?');
    await received(team.rachel);
    expect(await approvalsOf(team.rachel).show({ kind: 'answer', to: [], text: 'כן', replyTo: open.id })).toContain('אל: כל הצוות');
  });

  it('Given a shown draft, When it is sent, Then it goes to the people who were shown, and once only', async () => {
    const approvals = approvalsOf(team.lea);
    await approvals.show(draft);
    expect(approvals.take(draft)).toEqual(['URACHEL']);
    expect(() => approvals.take(draft)).toThrow('Nothing was sent');
  });

  it.each([
    ['text', { ...draft, text: 'סיימתי!' }], ['recipients', { ...draft, to: ['רחל', 'שרה'] }], ['kind', { ...draft, kind: 'task' }], ['answered message', { ...draft, replyTo: 'x' }],
  ] as [string, Draft][])('Given a shown draft, When another %s is sent, Then it is refused', async (_, changed) => {
    const approvals = approvalsOf(team.lea);
    await approvals.show(draft);
    expect(() => approvals.take(changed)).toThrow('Nothing was sent');
  });

  it('Given a chosen channel name, When it is shown, Then it is there only for a private message, and another name is refused', async () => {
    const approvals = approvalsOf(team.lea);
    expect(await approvals.show({ ...draft, channelName: 'עיצוב' })).toContain('שם הערוץ, אם ייפתח חדש: עיצוב\n');
    expect(await approvals.show({ ...draft, to: ['all'], channelName: 'עיצוב' })).not.toContain('שם הערוץ');
    expect(() => approvals.take({ ...draft, channelName: 'אחר' })).toThrow('Nothing was sent');
  });

  it('Given a draft shown long ago, When it is sent, Then it is refused', async () => {
    const approvals = approvalsOf(team.lea);
    await approvals.show(draft);
    vi.useFakeTimers({ now: Date.now() + 25 * 60 * 60_000 });
    expect(() => approvals.take(draft)).toThrow('Nothing was sent');
  });

  it('Given nothing was approved, When a draft is only shown, Then Slack receives nothing', async () => {
    team.slack.calls.length = 0;
    await approvalsOf(team.lea).show(draft);
    expect(team.slack.callsTo('chat.postMessage')).toEqual([]);
  });
});

describe('Feature: approving in words', () => {
  const say = (words: string, conversation = 's1') => hearUser(team.lea.local, conversation, words);
  const preview = async (shown: Draft) => {
    await approvalsOf(team.lea).preview(shown, 's1');
    display(team.lea.local, 's1');
  };
  const isApproved = async (sent: Draft = draft, conversation = 's1') => (await approvalsOf(team.lea).request(sent, conversation)).isApproved;

  it('Given a shown draft, When she approves in her next message, Then it is approved once', async () => {
    await preview(draft);
    expect(say('מאשרת!')).toBe(true);
    expect(await isApproved()).toBe(true);
    expect(approvalsOf(team.lea).take(draft)).toEqual(['URACHEL']);
    expect(await isApproved()).toBe(false);
  });

  it('Given a draft that was only prepared, or that a subagent prepared unseen, Then it is neither sent nor approved', async () => {
    await approvalsOf(team.lea).preview(draft, 's1');
    expect(() => approvalsOf(team.lea).take(draft)).toThrow('Nothing was sent');
    expect(say('מאשרת')).toBe(false);
    expect(await isApproved()).toBe(false);
  });

  it.each([['another text', { ...draft, text: 'אחר' }], ['other recipients', { ...draft, to: ['all'] }], ['another kind', { ...draft, kind: 'task' }]] as [string, Draft][])(
    'Given an approval in words, When %s is sent, Then it does not count', async (_, changed) => {
      await preview(draft);
      say('מאשרת');
      expect(await isApproved(changed)).toBe(false);
    });

  it('Given nothing was approved, or something else was said, shown or approved elsewhere, Then it is not approved', async () => {
    expect(say('מאשרת')).toBe(false);
    expect(await isApproved()).toBe(false);
    await preview(draft);
    expect(await isApproved()).toBe(false);
    await preview(draft);
    say('רגע');
    say('מאשרת');
    expect(await isApproved()).toBe(false);
    await preview(draft);
    say('מאשרת', 's2');
    expect(await isApproved()).toBe(false);
    await preview(draft);
    say('מאשרת');
    await preview({ ...draft, text: 'אחר' });
    expect(await isApproved()).toBe(false);
  });

  it('Given a draft shown long ago, When she approves in words, Then it does not count', async () => {
    await preview(draft);
    vi.useFakeTimers({ now: Date.now() + 31 * 60_000, toFake: ['Date'] });
    expect(say('מאשרת')).toBe(false);
  });
});
