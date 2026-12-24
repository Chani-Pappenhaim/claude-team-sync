import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newsToWakeFor } from '../../src/app/waiting.ts';
import { Watcher } from '../../src/app/watcher.ts';
import { taggedIn } from '../../src/core/team.ts';
import { announcement, contextFor, describeMessage } from '../../src/entry/present.ts';
import { received, startTeam, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => {
  team = await startTeam();
  team.sara.inbox.take('s1');
});
afterEach(() => team.slack.stop());
const type = (text: string) => team.slack.type(team.slack.channel, 'ULEA', text);

describe('Feature: noticing who a message is for', () => {
  it('Given a message that tags someone else, Then it wakes nobody else, and is shown as meant for her', async () => {
    type('<@URACHEL> תבדקי את הטופס');
    const [message] = await received(team.sara);
    expect(message).toMatchObject({ text: '@רחל תבדקי את הטופס', tagged: ['URACHEL'], isForOthers: true });
    expect(newsToWakeFor(team.sara)).toEqual([]);
    const fresh = team.sara.inbox.take('s1');
    const members = team.sara.roster.known();
    expect(describeMessage(fresh[0]!, members)).toMatchObject({ tags: ['רחל'], forOthers: true });
    expect(contextFor(fresh, null, members, 'prompt')).toContain('do not answer it');
    expect(announcement(fresh)).toBe('הודעה מאת לאה, עם תיוג של מישהי אחרת');
  });

  it('Given the same message, When the tagged person checks, Then it is for her and wakes her', async () => {
    team.rachel.inbox.take('r1');
    type('<@URACHEL> תבדקי');
    expect((await received(team.rachel))[0]!.isForOthers).toBe(false);
    expect(newsToWakeFor(team.rachel)).toHaveLength(1);
  });

  it('Given a tag of someone else, Then no Windows notification appears, and one that tags both or everybody does appear', async () => {
    const told: string[][] = [];
    const watcher = new Watcher({ ...team.sara, user: 'USARA' }, {}, (m) => told.push(m.map((x) => x.text)));
    await watcher.check();
    type('<@URACHEL> א');
    await watcher.check();
    expect(told).toEqual([]);
    type('<@URACHEL> <@USARA> ב');
    type('<!channel> <@URACHEL> ג');
    type('בלי תיוג');
    await watcher.check();
    expect(told).toEqual([['@רחל @שרה ב', '@channel @רחל ג', 'בלי תיוג']]);
  });

  const forOthers = async (reader = team.sara) => (await received(reader)).map((m) => m.isForOthers);

  it('Given a private message or task that only mentions someone who is not in it, Then it is for the one who received it', async () => {
    await team.lea.messenger.send('message', ['שרה'], 'תתאמי עם @רחל');
    await team.lea.messenger.send('task', ['שרה', 'רחל'], 'טופס, @רחל מתחילה');
    await team.lea.messenger.send('message', ['שרה', 'רחל'], '@רחל אפשר?');
    expect(await forOthers()).toEqual([false, false, true]);
  });

  it('Given an answer to her own question, or a writer who tags herself, Then it is not for others', async () => {
    const question = await team.sara.messenger.send('question', ['all'], 'מי מטפלת?');
    await received(team.lea);
    await team.lea.messenger.reply(question.id, 'תשאלי את @רחל');
    type('אצלי, <@ULEA>');
    expect(await forOthers()).toEqual([false, false, false]);
    expect(await forOthers(team.rachel)).toEqual([false, false, false]);
  });

  it('finds tags by id, username and name, without mistaking addresses or longer words', () => {
    const member = (id: string, handle: string, name: string) => ({ id, handle, name, isLead: false });
    const members = [member('U1', 'sara', 'שרה'), member('U2', 'sarac', 'שרה כהן'), member('U3', 'rachel', 'רחל'), member('U4', 'rachel2', 'רחל')];
    const tagged = (text: string) => taggedIn(text, members).map((m) => m.id);
    expect(tagged('@שרה כהן, אפשר?')).toEqual(['U2']);
    expect(tagged('@שרה אפשר?')).toEqual(['U1']);
    expect(tagged('@Sara')).toEqual(['U1']);
    expect(tagged('@U3 שלום')).toEqual(['U3']);
    expect(tagged('@U3 ו@U1 ול@sarac')).toEqual(['U3', 'U1', 'U2']);
    expect(tagged('@רחל')).toEqual(['U3', 'U4']);
    expect(tagged('mail@sara @שרהלה שרה')).toEqual([]);
    expect(tagged('@subteam @שרה')).toEqual([]);
  });
});
