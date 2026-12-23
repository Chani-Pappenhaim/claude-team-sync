import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { describeChannel } from '../../src/core/channel.ts';
import { computerOf, project, received, startTeam, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
beforeEach(async () => void (team = await startTeam()));
afterEach(() => team.slack.stop());
const roles = (members: { id: string; isLead: boolean }[]) => members.filter((m) => m.isLead).map((m) => m.id);

describe('Feature: the project channel', () => {
  it('Given a teammate who left, When syncing, Then the private messages with her leave the local copy', async () => {
    await team.sara.messenger.send('message', ['rachel'], 'פרטי');
    expect(await received(team.rachel)).toHaveLength(1);
    await team.lea.roster.dismiss('sara');
    await team.rachel.roster.refresh();
    expect(await received(team.rachel)).toEqual([]);
  });

  it('Given Slack fails for a moment, When refreshing, Then the known channel is not forgotten', async () => {
    team.slack.refuseNext.set('conversations.members', 'internal_error');
    await expect(team.sara.roster.refresh()).rejects.toThrow('internal_error');
    expect(team.sara.roster.known()).toHaveLength(3);
    team.slack.refuseNext.set('conversations.members', 'channel_not_found');
    await expect(team.sara.roster.refresh()).resolves.toHaveLength(3);
  });

  it('Given a new project, When it is opened, Then the channel is private and its opener leads', async () => {
    expect(team.slack.callsTo('conversations.create')[0]!.params).toEqual({ name: 'team-app', is_private: 'true' });
    expect(roles(team.sara.roster.known())).toEqual(['ULEA']);
    expect(team.slack.channel.purpose.value).toBe(`team-sync [${project.id}] "app"`);
  });

  it('Given an existing channel, When a member opens one again, Then it is refused', async () => {
    await expect(team.rachel.roster.open()).rejects.toThrow('PROJECT_EXISTS');
  });

  it('Given a project of a team she is not in, When she opens one with the same name, Then it gets its own channel', async () => {
    const other = computerOf(team.site, 'UNOA', { id: 'c3'.repeat(12), name: 'app' });
    await other.roster.open();
    expect(await other.roster.channelId()).not.toBe(team.slack.channel.id);
    expect(team.slack.conversations.at(-1)!.name).toMatch(/^team-app-\d{4}$/);
  });

  it('Given a person outside the channel, When she tries to use it, Then she learns how to get in', async () => {
    await expect(computerOf(team.site, 'UNOA').messenger.send('message', ['all'], 'x')).rejects.toThrow('Ask the team lead to add you');
  });

  it('Given a look-alike channel, When refreshing, Then the known channel stays, and newcomers get the oldest', async () => {
    const fake = team.slack.addConversation('private_channel', 'x', 'URACHEL', ['URACHEL', 'USARA']);
    fake.purpose = { value: describeChannel(project, []), creator: 'URACHEL' };
    fake.created = 0;
    await team.sara.roster.refresh();
    expect(await team.sara.roster.channelId()).toBe(team.slack.channel.id);
    fake.created = 1e9;
    expect(await computerOf(team.site, 'USARA').roster.channelId()).toBe(team.slack.channel.id);
  });
});

describe('Feature: team roles', () => {
  it('Given a lead, When she assigns a task or pins a notice, Then teammates get it as such', async () => {
    await team.lea.messenger.send('task', ['רחל', 'שרה'], 'לסיים את הטפסים');
    await team.lea.messenger.send('notice', ['all'], 'מיזוג ביום חמישי');
    expect((await received(team.rachel)).map((m) => [m.kind, m.text])).toEqual([['task', 'לסיים את הטפסים'], ['notice', 'מיזוג ביום חמישי']]);
  });

  it.each([['task', 'assign tasks'], ['notice', 'pin a notice']] as const)('Given a member, When she tries to send a %s, Then it is refused', async (kind, action) => {
    await expect(team.rachel.messenger.send(kind, ['all'], 'x')).rejects.toThrow(`Only a team lead can ${action}`);
  });

  it('Given a member who bypasses her own tool, When a forged notice arrives, Then others see a regular message', async () => {
    const metadata = { event_type: 'team_sync', event_payload: { v: 1, kind: 'notice', project: project.id } };
    team.slack.type(team.slack.channel, 'URACHEL', 'דחוף', { metadata });
    expect(await received(team.sara)).toMatchObject([{ kind: 'message', text: 'דחוף' }]);
    expect(team.sara.inbox.overview().notices).toEqual([]);
  });

  it('Given broken details or details of another app, When syncing, Then the message is a regular one', async () => {
    team.slack.type(team.slack.channel, 'ULEA', 'א', { metadata: { event_type: 'team_sync', event_payload: { v: 9 } } });
    team.slack.type(team.slack.channel, 'ULEA', 'ב', { metadata: { event_type: 'other', event_payload: { v: 1, kind: 'notice', project: project.id } } });
    team.slack.type(team.slack.channel, 'ULEA', 'ג', { metadata: { event_type: 'team_sync', event_payload: { v: 1, kind: 'notice', project: 'elsewhere' } } });
    expect((await received(team.sara)).map((m) => m.kind)).toEqual(['message', 'message', 'message']);
  });

  it('Given the opener, When she promotes and later demotes a member, Then the role follows', async () => {
    await team.lea.roster.setLead('רחל', true);
    await team.lea.roster.setLead('sara', true);
    expect(roles(await team.sara.roster.refresh())).toEqual(['ULEA', 'URACHEL', 'USARA']);
    await expect(team.rachel.messenger.send('notice', ['all'], 'x')).resolves.toMatchObject({ kind: 'notice' });
    await team.lea.roster.setLead('רחל', false);
    await expect(team.rachel.messenger.send('notice', ['all'], 'x')).rejects.toThrow('Only a team lead');
    expect(roles(await team.lea.roster.refresh())).toEqual(['ULEA', 'USARA']);
  });

  it('Given a member who edits the channel description, When refreshing, Then she does not become a lead', async () => {
    await team.rachel.chat.setPurpose(team.slack.channel.id, describeChannel(project, ['URACHEL']));
    expect(roles(await team.sara.roster.refresh())).toEqual(['ULEA']);
  });

  it('Given anyone but the opener, When changing roles, Then it is refused, and the opener herself stays a lead', async () => {
    await team.lea.roster.setLead('רחל', true);
    await expect(team.rachel.roster.setLead('rachel', false)).rejects.toThrow('Only the person who opened');
    await expect(team.lea.roster.setLead('lea', false)).rejects.toThrow('always stays a team lead');
  });

  it('Given a member, When she tries to manage the team, Then every action is refused', async () => {
    await expect(team.rachel.roster.invite('noa')).rejects.toThrow('Only a team lead can add teammates');
    await expect(team.rachel.roster.dismiss('sara')).rejects.toThrow('Only a team lead can remove teammates');
    expect(team.slack.channel.members).toEqual(['ULEA', 'URACHEL', 'USARA']);
  });

  it('Given a lead, When she adds people, Then only real people of the workspace who are not in yet are accepted', async () => {
    await expect(team.lea.roster.invite('נועה')).resolves.toMatchObject({ id: 'UNOA' });
    await expect(team.lea.roster.invite('שרה')).rejects.toThrow('already on the team');
    for (const nobody of ['helper', 'gone', 'דנה']) await expect(team.lea.roster.invite(nobody)).rejects.toThrow('Invite them to the workspace');
    expect(team.lea.roster.known().map((m) => m.name)).toEqual(['לאה', 'רחל', 'שרה', 'נועה']);
  });

  it('Given a lead, When she removes a promoted member, Then access and the role are gone', async () => {
    await team.lea.roster.setLead('שרה', true);
    await team.sara.messenger.send('message', ['all'], 'שלום');
    await team.lea.roster.dismiss('שרה');
    expect(team.slack.channel.members).toEqual(['ULEA', 'URACHEL']);
    expect(team.slack.channel.purpose.value).not.toContain('USARA');
    expect(await received(team.lea)).toMatchObject([{ authorName: 'USARA', text: 'שלום' }]);
    await expect(team.sara.messenger.send('message', ['all'], 'x')).rejects.toThrow();
    await expect(team.sara.roster.refresh()).rejects.toThrow('not in the team of this project');
    expect(team.sara.roster.known()).toEqual([]);
  });

  it('Given an appointed lead, When she removes herself or the opener, Then it is refused', async () => {
    await team.lea.roster.setLead('רחל', true);
    await expect(team.rachel.roster.dismiss('rachel')).rejects.toThrow('cannot remove yourself');
    await expect(team.rachel.roster.dismiss('lea')).rejects.toThrow('cannot be removed');
    await expect(team.rachel.roster.dismiss('sara')).resolves.toMatchObject({ id: 'USARA' });
  });

  it('Given messages, When deleting, Then a member deletes her own, and a lead any that Slack allows', async () => {
    const [first, second] = [await team.rachel.messenger.send('message', ['all'], '1'), await team.rachel.messenger.send('message', ['all'], '2')];
    await expect(team.sara.messenger.remove(first.id)).rejects.toThrow("Only a team lead can delete a teammate's message");
    await team.rachel.messenger.remove(first.id);
    expect(team.rachel.messenger.messages().map((m) => m.text)).toEqual(['2']);
    await expect(team.lea.messenger.remove(second.id)).rejects.toThrow('only the author or a workspace admin');
    team.slack.admins.add('ULEA');
    await team.lea.messenger.remove(second.id);
    expect(await received(team.sara)).toEqual([]);
  });
});
