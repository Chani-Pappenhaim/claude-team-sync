import { describe, expect, it } from 'vitest';
import type { TeamMessage } from '../../src/app/messenger.ts';
import { contextFor, type Moment } from '../../src/entry/present.ts';

const message: TeamMessage = {
  id: 'C1-1', kind: 'message', author: 'U1', authorName: 'לאה', to: ['U2'], replyTo: null, sentAt: '2026-01-01T00:00:00.000Z',
  editedAt: null, isPrivate: true, tagged: [], isForOthers: false, text: 'הגיע?', files: [],
};
const told = (moment: Moment) => contextFor([message], null, [], moment) ?? '';

describe('Feature: telling the user about news where she can see it', () => {
  it.each<Moment>(['prompt', 'working', 'idle'])('Given a conversation in a project thread, When news arrives (%s), Then Claude is told to post it there once', (moment) => {
    expect(told(moment)).toContain('post the line there with that tool, once');
  });

  it.each<Moment>(['prompt', 'working', 'idle'])('Given a thread that others read, When a private message arrives (%s), Then its text is kept out', (moment) => {
    expect(told(moment)).toContain('post only who wrote, without what a private message says');
  });

  it('Given an idle conversation, When it wakes, Then posting to the user is the only tool it may use', () => {
    expect(told('idle')).toContain('Use no tool, except one that posts to the user');
    expect(told('idle')).not.toContain('without using any tool');
  });

  it('Given no news, Then nothing is said', () => expect(contextFor([], null, [], 'idle')).toBeNull());
});
