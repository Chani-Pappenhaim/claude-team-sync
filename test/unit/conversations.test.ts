import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import { ConversationLinks } from '../../src/app/links.ts';
import { knownConversations } from '../../src/panel/conversations.ts';
import { temporaryFolder } from '../support/team.ts';

const [app, site] = [{ id: 'a', name: 'app' }, { id: 'b', name: 'site' }];

describe('which project a conversation belongs to', () => {
  const links = () => new ConversationLinks(new FileStore(temporaryFolder()), 'T1');
  it('prefers the choice for the conversation over the choice for its folder', () => {
    const chosen = links();
    chosen.choose(app, { conversations: [], folders: ['/work/x'] }, { conversations: [], folders: [] });
    chosen.connect(site, { id: '1', folder: '/work/x' });
    expect(chosen.projectOf({ id: '1', folder: '/work/x' })).toEqual(site);
    expect(chosen.projectOf({ id: '2', folder: '/work/x/' })).toEqual(app);
    expect(chosen.projectOf({ id: null, folder: '/work/x/.claude/worktrees/copy' })).toEqual(app);
    expect(chosen.projectOf({ id: '2', folder: '/work/x/inner' })).toBeNull();
    expect(chosen.projectOf({ id: '2', folder: '/work' })).toBeNull();
  });
  it('connects the folder when the conversation is unknown', () => {
    const chosen = links();
    chosen.connect(app, { id: null, folder: '/work/x' });
    expect(chosen.projectOfFolder('/work/x')).toEqual(app);
  });
});

describe('conversations of Claude Code', () => {
  let root = '';
  const save = (name: string, lines: object[], ageDays = 0) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n'));
    const time = Date.now() / 1000 - ageDays * 86_400;
    fs.utimesSync(file, time, time);
  };
  const says = (content: unknown, more = {}) => ({ type: 'user', cwd: '/work/x', message: { content }, ...more });
  beforeEach(() => void (root = temporaryFolder()));

  it('are named by the person, by Claude, or by the first request', async () => {
    save('x/1.jsonl', [says('hello'), { type: 'custom-title', customTitle: 'old' }, { type: 'custom-title', customTitle: 'שלי' }, { type: 'ai-title', aiTitle: 'auto' }], 1);
    save('x/2.jsonl', [says('hello'), { type: 'ai-title', aiTitle: 'auto' }], 2);
    save('x/3.jsonl', [says('note', { isMeta: true }), says('<command>'), says([{ type: 'image' }, { type: 'text', text: 'לבנות\nטופס ' + 'x'.repeat(90) }])], 3);
    const [folder] = await knownConversations(root);
    expect(folder!.folder).toBe('/work/x');
    expect(folder!.conversations.map((c) => [c.id, c.title])).toEqual([['1', 'שלי'], ['2', 'auto'], ['3', `לבנות טופס ${'x'.repeat(69)}…`]]);
  });
  it('are listed under the folder they were moved to', async () => {
    save('C--work-new-app/1.jsonl', [says('a', { cwd: 'C:\\work\\old' }), says('b', { cwd: 'C:\\work\\new app' }), says('c', { cwd: 'C:\\work\\new app\\src' })]);
    expect((await knownConversations(root)).map((f) => f.folder)).toEqual(['C:\\work\\new app']);
  });
  it('are gathered together when they have no folder', async () => {
    for (const id of ['1', '2']) save(`s${id}/${id}.jsonl`, [says('a', { cwd: `C:\\Claude\\scratch-workspaces\\x\\scratch-${id}` })]);
    const found = await knownConversations(root);
    expect(found.map((f) => [f.folder, f.conversations.length])).toEqual([[null, 2]]);
  });
  it('are named even when the only request is deep inside a large record', async () => {
    const filler = Array.from({ length: 700 }, () => ({ type: 'assistant', cwd: '/work/x', text: 'א'.repeat(500) }));
    save('x/1.jsonl', [...filler, says('באמצע'), ...filler]);
    expect((await knownConversations(root))[0]!.conversations[0]!.title).toBe('באמצע');
  });
  it('skip old, empty and damaged records, and helpers of a conversation', async () => {
    save('x/old.jsonl', [says('a')], 91);
    save('x/empty.jsonl', []);
    save('x/1/subagents/helper.jsonl', [says('a')]);
    fs.writeFileSync(path.join(root, 'x', 'bad.jsonl'), '{"type":\nnull\n7');
    expect(await knownConversations(root)).toEqual([]);
    expect(await knownConversations(path.join(root, 'none'))).toEqual([]);
  });
  it('are read from both ends of a very large record', async () => {
    const filler = Array.from({ length: 900 }, () => ({ type: 'assistant', text: 'א'.repeat(500) }));
    save('x/1.jsonl', [says('start'), ...filler, { type: 'ai-title', aiTitle: 'סוף' }]);
    expect((await knownConversations(root))[0]!.conversations[0]!.title).toBe('סוף');
  });
});
