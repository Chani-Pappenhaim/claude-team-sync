import { describe, expect, it } from 'vitest';
import { decodeEnvelope, encodeBody, signedContent } from '../../src/core/message.ts';
import { findMember, requireLead, resolveRecipients, type Member } from '../../src/core/team.ts';

const member = (login: string, name: string, isLead = false): Member => ({ login, name, isLead, encryptionKey: '', signingKey: '', keyChanged: false });
const team = [member('lea', 'לאה', true), member('rachel', 'רחל'), member('r-cohen', 'רחל'), member('sara', 'Sara K')];

describe('choosing teammates', () => {
  it('finds by login or by name, ignoring case, spaces and @', () => {
    expect(findMember(team, ' @LEA'.trim()).login).toBe('lea');
    expect(findMember(team, ' sara k ').login).toBe('sara');
  });
  it('asks which one when a name is shared', () => {
    expect(() => findMember(team, 'רחל')).toThrow('More than one teammate is called "רחל". Use the GitHub login: rachel, r-cohen.');
  });
  it('lists who exists when nobody matches', () => {
    expect(() => findMember(team.slice(0, 1), 'נועה')).toThrow('Teammates: לאה (lea).');
    expect(() => findMember([], 'נועה')).toThrow('Teammates: none yet.');
  });
  it('sorts, removes repeats and leaves out the sender', () => {
    expect(resolveRecipients(team, ['sara', 'lea', 'לאה', 'rachel'], 'rachel')).toEqual(['lea', 'sara']);
  });
  it('treats any mention of everyone as the whole team', () => {
    expect(resolveRecipients(team, ['sara', 'ALL'], 'rachel')).toEqual(['all']);
  });
  it('does not take a stranger for a lead', () => {
    expect(() => requireLead(team, 'stranger', 'do this')).toThrow('Only a team lead can do this.');
  });
});

describe('message format', () => {
  const base = { v: 1 as const, type: 'message' as const, kind: 'message' as const, project: 'p', to: ['a'], sentAt: 't' };
  it('survives text and details that look like its own markers', () => {
    const envelope = { ...base, project: 'a --> b <!-- c', signature: 's' };
    expect(decodeEnvelope(encodeBody(envelope, 'x --> y'))).toEqual({ details: envelope, text: 'x --> y' });
  });
  it('ignores a body without the opening marker', () => {
    expect(decodeEnvelope(`hello ${encodeBody({ ...base, signature: 's' }, 'x')}`)).toBeNull();
  });
  it('signs every detail', () => {
    const box = { from: 'f', keys: { a: '1' }, data: 'd' };
    const variants = [
      signedContent('u', base, 'x'), signedContent('w', base, 'x'), signedContent('u', base, 'y'),
      signedContent('u', { ...base, kind: 'task' }, 'x'), signedContent('u', { ...base, project: 'q' }, 'x'),
      signedContent('u', { ...base, to: ['b'] }, 'x'), signedContent('u', { ...base, replyTo: 5 }, 'x'),
      signedContent('u', { ...base, sentAt: 'later' }, 'x'), signedContent('u', { ...base, box }, 'x'),
      signedContent('u', { ...base, box: { ...box, data: 'e' } }, 'x'), signedContent('u', { ...base, box: { ...box, from: 'g' } }, 'x'),
      signedContent('u', { ...base, box: { ...box, keys: { a: '2' } } }, 'x'),
    ];
    expect(new Set(variants).size).toBe(variants.length);
  });
});
