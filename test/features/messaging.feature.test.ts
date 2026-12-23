import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computerOf, received, startTeam, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => void (team = await startTeam()));
afterEach(() => team.slack.stop());

describe('Feature: messages between teammates', () => {
  it('Given a team, When a member writes to everyone, Then all of them can read it', async () => {
    const sent = await team.rachel.messenger.send('message', ['all'], 'שיניתי את <users> & "טבלה"');
    for (const reader of [team.lea, team.sara]) {
      expect(await received(reader)).toEqual([
        { id: sent.id, author: 'URACHEL', authorName: 'רחל', text: 'שיניתי את <users> & "טבלה"', isPrivate: false, kind: 'message', to: ['all'], replyTo: null, sentAt: sent.sentAt },
      ]);
    }
    expect(team.slack.channel.messages[0]!.text).toBe('שיניתי את &lt;users&gt; &amp; "טבלה"');
  });

  it('Given a text with a Slack command, When sending, Then nobody is summoned by it', async () => {
    await team.rachel.messenger.send('message', ['all'], 'שלום <!channel>');
    expect(team.slack.channel.messages[0]!.text).not.toContain('<');
  });

  it('Given three teammates, When one writes to two by name, Then only a private group conversation gets it', async () => {
    await team.rachel.messenger.send('question', ['לאה', '@sara'], 'סיימתן?');
    for (const reader of [team.lea, team.sara]) expect(await received(reader)).toMatchObject([{ text: 'סיימתן?', isPrivate: true, kind: 'question', to: ['ULEA', 'USARA'] }]);
    expect(team.slack.channel.messages).toEqual([]);
    expect(team.slack.direct('ULEA', 'URACHEL', 'USARA').messages[0]!.text).toBe('*\u200f[app · שאלה]* סיימתן?');
  });

  it('Given a private message, When someone else checks, Then she sees nothing, even as team lead', async () => {
    await team.rachel.messenger.send('message', ['שרה'], 'רק לך');
    expect(await received(team.lea)).toEqual([]);
    expect(team.rachel.messenger.messages()).toMatchObject([{ text: 'רק לך', to: ['USARA'] }]);
    expect(await received(team.sara)).toMatchObject([{ text: 'רק לך' }]);
  });

  it('Given a private question, When it is answered, Then the answer is private and tied to it', async () => {
    const question = await team.rachel.messenger.send('question', ['sara'], 'מוכן?');
    await team.sara.messenger.reply(question.id, 'כן');
    expect((await received(team.rachel)).at(-1)).toMatchObject({ kind: 'answer', text: 'כן', replyTo: question.id, to: ['URACHEL'], isPrivate: true });
    expect(await received(team.lea)).toEqual([]);
  });

  it('Given a public question, When it is answered and answered again, Then everyone gets each answer once', async () => {
    const question = await team.rachel.messenger.send('question', ['all'], 'מי על ההתחברות?');
    const first = await team.sara.messenger.reply(question.id, 'אני');
    await team.rachel.messenger.reply(first.id, 'תודה');
    expect((await received(team.lea)).map((m) => [m.text, m.replyTo])).toEqual([['מי על ההתחברות?', null], ['אני', question.id], ['תודה', first.id]]);
    expect(team.slack.channel.messages.every((m, i) => i === 0 || m.thread_ts === team.slack.channel.messages[0]!.ts)).toBe(true);
  });

  it('Given two projects, When messages are sent in one, Then the other shows none of them', async () => {
    const other = { id: 'github.com/team/other', name: 'other' };
    const elsewhere = [computerOf(team.site, 'ULEA', other), computerOf(team.site, 'USARA', other)] as const;
    await elsewhere[0].roster.open();
    await elsewhere[0].roster.invite('sara');
    await team.lea.messenger.send('message', ['all'], 'כללי');
    await team.lea.messenger.send('message', ['sara'], 'פרטי');
    expect(await received(elsewhere[1])).toEqual([]);
    expect(await received(team.sara)).toHaveLength(2);
  });

  it.each([
    [['דנה'], 'שלום', 'No teammate called "דנה"'],
    [['rachel'], 'שלום', 'other than yourself'],
    [['all'], ' \n ', 'empty'],
    [['all'], 'א'.repeat(4001), 'too long (4001 characters'],
  ])('Given a mistake in the request (%#), When sending, Then it is refused and nothing is posted', async (to, text, reason) => {
    await expect(team.rachel.messenger.send('message', to, text)).rejects.toThrow(reason);
    expect(team.slack.callsTo('chat.postMessage')).toEqual([]);
  });

  it('Given a text of exactly the allowed length, When sending, Then it is accepted', async () => {
    await expect(team.rachel.messenger.send('message', ['all'], 'א'.repeat(4000))).resolves.toBeTruthy();
  });

  it('Given a teammate who joined a moment ago, When writing to her, Then she is found', async () => {
    await team.lea.roster.invite('נועה');
    await expect(team.rachel.messenger.send('message', ['נועה'], 'ברוכה הבאה')).resolves.toMatchObject({ to: ['UNOA'] });
  });

  it('Given an unknown message, When answering, Then the person is told', async () => {
    await expect(team.rachel.messenger.reply('G1-5.0', 'x')).rejects.toThrow('There is no message G1-5.0');
  });

  it('Given too many names, When writing privately, Then writing to everyone is suggested', async () => {
    for (let i = 1; i <= 9; i++) {
      team.slack.users.push({ id: `UX${i}`, name: `x${i}`, profile: {} });
      team.slack.channel.members.push(`UX${i}`);
    }
    await team.rachel.roster.refresh();
    const names = Array.from({ length: 9 }, (_, i) => `x${i + 1}`);
    await expect(team.rachel.messenger.send('message', names, 'x')).rejects.toThrow('up to 8 people');
    await expect(team.rachel.messenger.send('message', names.slice(1), 'x')).resolves.toBeTruthy();
  });
});

describe('Feature: writing in Slack itself', () => {
  it('Given a group conversation, When syncing again and again, Then its messages keep arriving', async () => {
    await team.rachel.messenger.send('message', ['lea', 'sara'], 'א');
    expect(await received(team.sara)).toHaveLength(1);
    await team.rachel.messenger.send('message', ['lea', 'sara'], 'ב');
    expect(await received(team.sara)).toMatchObject([{ text: 'א', to: ['ULEA', 'USARA'] }, { text: 'ב' }]);
  });

  it('Given an answer in a thread, When its author deletes it, Then only it disappears from her copy at once', async () => {
    const { ts } = team.slack.type(team.slack.channel, 'ULEA', 'שאלה');
    for (const text of ['כן', 'לא']) team.slack.type(team.slack.channel, 'USARA', text, { thread_ts: ts });
    const [, first] = await received(team.sara);
    await team.sara.messenger.remove(first!.id);
    expect(team.sara.messenger.messages().map((m) => m.text)).toEqual(['שאלה', 'לא']);
  });

  it('Given a message typed in the channel, When syncing, Then it arrives with names and links readable', async () => {
    team.slack.type(team.slack.channel, 'URACHEL', 'היי <@USARA> ו-<@UOTHER>, <https://a.co/x?a=1&amp;b=2|כאן> <https://b.co> <!here> 1 &lt; 2');
    expect(await received(team.sara)).toMatchObject([{ kind: 'message', to: ['all'], text: 'היי @שרה ו-@UOTHER, כאן (https://a.co/x?a=1&b=2) https://b.co @here 1 < 2' }]);
  });

  it('Given an answer typed in a thread, When syncing, Then it arrives as an answer, and later ones follow', async () => {
    const question = await team.rachel.messenger.send('question', ['all'], 'מתי?');
    const root = team.slack.channel.messages[0]!.ts;
    team.slack.type(team.slack.channel, 'USARA', 'מחר', { thread_ts: root });
    expect((await received(team.rachel)).at(-1)).toMatchObject({ kind: 'answer', text: 'מחר', replyTo: question.id, author: 'USARA' });
    const requests = team.slack.callsTo('conversations.replies').length;
    await team.rachel.messenger.sync();
    expect(team.slack.callsTo('conversations.replies')).toHaveLength(requests);
    team.slack.type(team.slack.channel, 'ULEA', 'או מחרתיים', { thread_ts: root });
    expect((await received(team.rachel)).map((m) => m.text)).toEqual(['מתי?', 'מחר', 'או מחרתיים']);
  });

  it('Given personal talk in a private conversation, When syncing, Then it is neither shown nor saved, but answers to the project are', async () => {
    const direct = team.slack.direct('URACHEL', 'USARA');
    const personal = team.slack.type(direct, 'URACHEL', 'עניין אישי');
    team.slack.type(direct, 'USARA', 'תשובה אישית', { thread_ts: personal.ts });
    await team.rachel.messenger.send('question', ['sara'], 'מוזג?');
    team.slack.type(direct, 'USARA', 'כן', { thread_ts: direct.messages.at(-1)!.ts });
    expect((await received(team.rachel)).map((m) => m.text)).toEqual(['מוזג?', 'כן']);
    const saved = team.rachel.local.names('messages/T1-github.com%2Fteam%2Fapp').map((n) => JSON.stringify(team.rachel.local.read(n)));
    expect(saved.join()).toContain('מוזג?');
    expect(saved.join()).not.toContain('אישי');
  });

  it('Given talks with people outside the team, When syncing, Then their history is never requested', async () => {
    const outside = [team.slack.direct('URACHEL', 'UNOA'), team.slack.direct('URACHEL', 'USARA', 'UNOA'), team.slack.direct('URACHEL')];
    await team.rachel.messenger.sync();
    const asked = team.slack.callsTo('conversations.history').map((c) => c.params.channel);
    for (const { id } of outside) expect(asked).not.toContain(id);
  });

  it('Given system notes and automated posts, When syncing, Then they are left out', async () => {
    team.slack.type(team.slack.channel, 'URACHEL', 'joined', { subtype: 'channel_join' });
    team.slack.type(team.slack.channel, '', 'build passed', { subtype: 'bot_message' });
    team.slack.type(team.slack.channel, 'URACHEL', 'קובץ', { subtype: 'file_share' });
    expect((await received(team.sara)).map((m) => m.text)).toEqual(['קובץ']);
  });

  it('Given an edited and a deleted message, When syncing, Then the local copy follows', async () => {
    await team.rachel.messenger.send('message', ['all'], 'א');
    await team.rachel.messenger.send('message', ['all'], 'ב');
    expect(await received(team.sara)).toHaveLength(2);
    team.slack.channel.messages.shift();
    team.slack.channel.messages[0]!.text = 'ב מתוקן';
    expect((await received(team.sara)).map((m) => m.text)).toEqual(['ב מתוקן']);
  });
});
