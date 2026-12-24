import { describe, expect, it } from 'vitest';
import { channelNameFor, channelOf, chosenChannelName, describeChannel, leadsOf, newProject, projectsIn, type Channel } from '../../src/core/channel.ts';
import { addLabel, cleanText, removeLabel } from '../../src/core/message.ts';
import { findMember, requireLead, resolveRecipients, type Member } from '../../src/core/team.ts';

const member = (id: string, handle: string, name: string, isLead = false): Member => ({ id, handle, name, isLead });
const team = [member('U1', 'lea', 'לאה', true), member('U2', 'rachel', 'רחל'), member('U3', 'r-cohen', 'רחל'), member('U4', 'sara', 'Sara K')];

describe('choosing teammates', () => {
  it('finds by username, name or id, ignoring case, spaces and @', () => {
    expect(findMember(team, ' @LEA').id).toBe('U1');
    expect(findMember(team, ' sara k ').id).toBe('U4');
    expect(findMember(team, 'u2').id).toBe('U2');
  });
  it('asks which one when a name is shared', () => {
    expect(() => findMember(team, 'רחל')).toThrow('More than one person is called "רחל". Use the Slack username: rachel, r-cohen.');
  });
  it('lists who exists when nobody matches', () => {
    expect(() => findMember(team.slice(0, 1), 'נועה')).toThrow('No teammate called "נועה". Teammates: לאה (lea).');
    expect(() => findMember([], 'נועה')).toThrow('Teammates: none yet.');
  });
  it('sorts, removes repeats and leaves out the sender', () => {
    expect(resolveRecipients(team, ['sara', 'lea', 'לאה', 'rachel'], 'U2')).toEqual(['U1', 'U4']);
  });
  it('treats any mention of everyone as the whole team', () => {
    expect(resolveRecipients(team, ['sara', 'ALL'], 'U2')).toEqual(['all']);
  });
  it('does not take a stranger for a lead', () => {
    expect(() => requireLead(team, 'U9', 'do this')).toThrow('Only a team lead can do this.');
    expect(() => requireLead(team, 'U1', 'do this')).not.toThrow();
  });
});

describe('message text', () => {
  it('drops control characters but keeps lines', () => expect(cleanText(' a\r\nb\u0007\u001b \n')).toBe('a\nb'));
  it('adds a heading that can be removed again', () => {
    expect(addLabel('x', 'message', null)).toBe('x');
    expect(addLabel('x', 'message', 'my[app]*')).toBe('*\u200f[myapp]* x');
    for (const kind of ['question', 'status', 'task', 'notice'] as const) expect(removeLabel(addLabel('*[a]* x', kind, 'app'))).toBe('*[a]* x');
  });
});

const [p, q] = [{ id: 'aa'.repeat(12), name: 'אתר' }, { id: 'bb'.repeat(12), name: 'Bakery' }];

describe('shared projects', () => {
  it('get an id of their own and a clean name', () => {
    const [one, two] = [newProject(' אתר\n"הבית"  <b> '), newProject('אתר')];
    expect(one.name).toBe('אתר הבית b');
    expect(one.id).toMatch(/^[0-9a-f]{24}$/);
    expect(one.id).not.toBe(two.id);
  });
  it('need a name of a reasonable length', () => {
    expect(() => newProject(' "" ')).toThrow('needs a name');
    expect(() => newProject('x'.repeat(51))).toThrow('too long');
    expect(newProject('x'.repeat(50)).name).toHaveLength(50);
  });
});

describe('channel description', () => {
  const channel = (id: string, purpose: string, more: Partial<Channel> = {}): Channel => ({ id, purpose, creator: 'U1', purposeSetBy: 'U1', createdAt: 5, ...more });
  it('finds the oldest channel of the project only', () => {
    const channels = [channel('a', describeChannel(p, [])), channel('b', describeChannel(p, ['U2']), { createdAt: 3 }), channel('c', describeChannel(q, []), { createdAt: 1 }), channel('d', '')];
    expect(channelOf(channels, p.id)?.id).toBe('b');
    expect(channelOf(channels, 'cc')).toBeNull();
    expect(projectsIn(channels)).toEqual([p, q]);
  });
  it('lists the appointed leads only when the opener wrote them', () => {
    expect(leadsOf(channel('a', describeChannel(p, ['U2', 'U3'])))).toEqual(['U1', 'U2', 'U3']);
    expect(leadsOf(channel('a', describeChannel(p, ['U2']), { purposeSetBy: 'U2' }))).toEqual(['U1']);
    expect(leadsOf(channel('a', describeChannel(p, [])))).toEqual(['U1']);
  });
  it('refuses more leads than the description can hold', () => {
    expect(() => describeChannel(p, Array(17).fill('U0123456789'))).toThrow('too many team leads');
    expect(() => describeChannel(p, Array(16).fill('U0123456789'))).not.toThrow();
  });
  it.each([['My.App', 'team-my-app'], ['--', 'team-project'], ['אתר_1', 'team-אתר_1'], ['a b', 'team-a-b']])('names the channel of %s', (name, expected) =>
    expect(channelNameFor(name)).toBe(expected));
  it.each([['Home Page!', 'home-page'], ['עיצוב דף הבית', 'עיצוב-דף-הבית'], ['  ', null], [undefined, null], ['x'.repeat(90), 'x'.repeat(70)]])('turns the chosen name %s into one that Slack accepts', (text, expected) =>
    expect(chosenChannelName(text)).toBe(expected));
  it('refuses a chosen name without letters or digits', () => expect(() => chosenChannelName('!!')).toThrow('needs letters'));
});
