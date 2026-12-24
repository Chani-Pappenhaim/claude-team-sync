import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isWaiting, newsToWakeFor, startWaiting, stopWaiting } from '../../src/app/waiting.ts';
import { startTeam, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => {
  team = await startTeam();
  team.sara.inbox.take('s1');
});
afterEach(() => team.slack.stop());

const news = () => newsToWakeFor(team.sara).map((m) => m.text);

describe('Feature: waking an idle conversation', () => {
  it('Given an idle conversation, When a teammate writes, Then it wakes once', async () => {
    expect(news()).toEqual([]);
    await team.rachel.messenger.send('message', ['sara'], 'סיימתי');
    await team.sara.messenger.sync();
    expect([news(), news()]).toEqual([['סיימתי'], []]);
  });

  it('Given her own message, a status or a message another conversation showed, Then nothing wakes', async () => {
    await team.sara.messenger.send('message', ['all'], 'שלי');
    await team.rachel.messenger.send('status', ['all'], 'עובדת');
    await team.rachel.messenger.send('message', ['all'], 'הוצגה');
    await team.sara.messenger.sync();
    team.sara.inbox.take('s2');
    expect(news()).toEqual([]);
    await team.rachel.messenger.send('status', ['all'], 'עוד');
    await team.sara.messenger.send('message', ['all'], 'שוב שלי');
    await team.sara.messenger.sync();
    expect(news()).toEqual([]);
  });

  it('Given a project that was never shown, Then its old messages do not wake', async () => {
    await team.rachel.messenger.send('message', ['all'], 'ישן');
    await team.lea.messenger.sync();
    expect(newsToWakeFor(team.lea)).toEqual([]);
  });

  it('Given a wait, When a later one starts or work goes on, Then it ends', () => {
    const { local } = team.sara;
    startWaiting(local, 's1', 'a');
    startWaiting(local, 's2', 'x');
    expect(isWaiting(local, 's1', 'a')).toBe(true);
    startWaiting(local, 's1', 'b');
    expect([isWaiting(local, 's1', 'a'), isWaiting(local, 's1', 'b')]).toEqual([false, true]);
    stopWaiting(local, 's1');
    expect([isWaiting(local, 's1', 'b'), isWaiting(local, 's2', 'x')]).toEqual([false, true]);
  });
});
