import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newsToWakeFor } from '../../src/app/waiting.ts';
import { describeMessage } from '../../src/entry/present.ts';
import { received, startTeam, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => void (team = await startTeam()));
afterEach(() => team.slack.stop());

describe('Feature: editing a sent message', () => {
  it('Given a private task, When its author edits it, Then the text changes and everything else stays', async () => {
    const task = await team.lea.messenger.send('task', ['רחל'], 'פגישה ב-10');
    const edited = await team.lea.messenger.edit(task.id, 'פגישה ב-11 <!channel>');
    expect(edited).toMatchObject({ id: task.id, kind: 'task', text: 'פגישה ב-11 <!channel>', to: ['URACHEL'], sentAt: task.sentAt });
    expect(await received(team.rachel)).toEqual([expect.objectContaining({ id: task.id, kind: 'task', text: 'פגישה ב-11 <!channel>', isPrivate: true })]);
    expect(team.slack.room('ULEA', 'URACHEL').messages[0]!.text).toMatch(/^\*\u200f\[app · משימה\]\* פגישה ב-11 &lt;!channel&gt;$/);
    expect(team.lea.messenger.messages().map((m) => m.text)).toEqual(['פגישה ב-11 <!channel>']);
  });

  it('Given she already saw it, When it is edited, Then she is shown the new text once, without being woken', async () => {
    team.sara.inbox.take('s1');
    const { id } = await team.lea.messenger.send('message', ['all'], 'ישן');
    await received(team.sara);
    expect(team.sara.inbox.take('s1')).toHaveLength(1);
    await team.lea.messenger.edit(id, 'חדש');
    await received(team.sara);
    expect(newsToWakeFor(team.sara)).toEqual([]);
    const shown = team.sara.inbox.take('s1');
    expect(shown.map((m) => describeMessage(m, []))).toEqual([expect.objectContaining({ text: 'חדש', editedAt: expect.any(String) })]);
    expect(team.sara.inbox.take('s1')).toEqual([]);
    expect(team.lea.inbox.take('l1')).toEqual([]);
  });

  it("Given a teammate's message, a status or a message with files, When editing, Then it is refused", async () => {
    const { id } = await team.lea.messenger.send('message', ['all'], 'א');
    await received(team.rachel);
    await expect(team.rachel.messenger.edit(id, 'ב')).rejects.toThrow('Only the author');
    await team.lea.messenger.setStatus('עובדת');
    const status = team.lea.messenger.messages().at(-1)!;
    await expect(team.lea.messenger.edit(status.id, 'ב')).rejects.toThrow('set_status');
    team.slack.typeFile(team.slack.channel, 'ULEA', 'a.txt', 'x');
    const [file] = (await received(team.lea)).slice(-1);
    await expect(team.lea.messenger.edit(file!.id, 'ב')).rejects.toThrow('with files');
    await expect(team.lea.messenger.edit(id, ' ')).rejects.toThrow('empty');
    expect(team.slack.callsTo('chat.update')).toEqual([]);
  });

  it('Given Slack no longer allows editing, Then the reason is clear and the saved text stays', async () => {
    const { id } = await team.lea.messenger.send('message', ['all'], 'א');
    team.slack.refuseNext.set('chat.update', 'edit_window_closed');
    await expect(team.lea.messenger.edit(id, 'ב')).rejects.toThrow('too much time has passed');
    expect(team.lea.messenger.messages()[0]!.text).toBe('א');
  });
});
