import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Approvals, type Draft } from '../../src/app/approvals.ts';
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
