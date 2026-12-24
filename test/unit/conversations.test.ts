import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import { claudeProjectOf } from '../../src/adapters/claude-records.ts';
import { ConversationLinks, NOTHING } from '../../src/app/links.ts';
import { knownConversations } from '../../src/panel/conversations.ts';
import { temporaryFolder } from '../support/team.ts';

const [app, site] = [{ id: 'a', name: 'app', workspace: 'T1' }, { id: 'b', name: 'site', workspace: 'T2' }];

describe('which project a conversation belongs to', () => {
  const links = () => new ConversationLinks(new FileStore(temporaryFolder()));
  it('prefers the choice for the conversation over the choice for its folder', () => {
    const chosen = links();
    chosen.choose(app, { ...NOTHING, folders: ['/work/x'] }, NOTHING);
    chosen.connect(site, { id: '1', folder: '/work/x' });
    expect(chosen.projectOf({ id: '1', folder: '/work/x' })).toEqual(site);
    expect(chosen.projectOf({ id: '2', folder: '/work/x/' })).toEqual(app);
    expect(chosen.projectOf({ id: null, folder: '/work/x/.claude/worktrees/copy' })).toEqual(app);
    expect(chosen.projectOf({ id: '2', folder: '/work/x/inner' })).toBeNull();
    expect(chosen.projectOf({ id: '2', folder: '/work' })).toBeNull();
  });
  it('prefers the Claude project over the folder, and the conversation over both', () => {
    const asked: string[] = [];
    const chosen = new ConversationLinks(new FileStore(temporaryFolder()), (id) => (asked.push(id), id === '9' ? null : 'chan_1'));
    chosen.choose(app, { ...NOTHING, folders: ['/work/x'] }, NOTHING);
    expect(chosen.projectOf({ id: '1', folder: '/work/x' })).toEqual(app);
    expect(asked).toEqual([]);
    chosen.choose(site, { ...NOTHING, claudeProjects: ['chan_1'] }, NOTHING);
    expect(chosen.projectOf({ id: '1', folder: '/work/x' })).toEqual(site);
    expect(chosen.projectOf({ id: '9', folder: '/work/x' })).toEqual(app);
    chosen.connect(app, { id: '1', folder: '/y' });
    expect(chosen.projectOf({ id: '1', folder: '/y' })).toEqual(app);
  });
  it('keeps the choices that an earlier version saved', () => {
    const local = new FileStore(temporaryFolder());
    local.write('links/T1', { conversations: { 1: { id: 'a', name: 'app' } }, folders: {} });
    const chosen = new ConversationLinks(local);
    chosen.choose(site, { ...NOTHING, claudeProjects: ['chan_1'] }, NOTHING);
    expect([chosen.projectOfConversation('1'), chosen.projectOfClaudeProject('chan_1')]).toEqual([app, site]);
    expect(local.names('links')).toEqual([]);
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
  const wake = (id: string) => says(`<wake reason="mention" current-time="x">\n  <project id="${id}" type="project">`);
  const snapshot = (id: string, name: string) => ({ type: 'attachment', attachment: { type: 'prompt_snapshot', systemPrompt: [`Rules. Project: "${name}" (id: \`${id}\`) Visibility`] } });
  it('are gathered by the Claude project they belong to, before the folders', async () => {
    save('x/1.jsonl', [says('רגיל')], 1);
    save('x/2.jsonl', [wake('chan_a'), { type: 'ai-title', aiTitle: 'התחלה' }], 2);
    save('y/3.jsonl', [snapshot('chan_a', 'חנות "פרחים"'), says('עיצוב', { cwd: '/work/y' })], 3);
    save('x/4.jsonl', [snapshot('chan_b', 'אחר'), says('בדיקה')], 4);
    const found = await knownConversations(root);
    expect(found.map((g) => [g.claudeProject?.name ?? g.folder, g.conversations.map((c) => c.id)])).toEqual([
      ['חנות "פרחים"', ['2', '3']], ['אחר', ['4']], ['/work/x', ['1']], ['/work/y', []],
    ]);
    expect(['1', '2', '3', 'none', '../x/2'].map((id) => claudeProjectOf(id, root))).toEqual([null, 'chan_a', 'chan_a', null, null]);
    expect(claudeProjectOf('2', path.join(root, 'none'))).toBeNull();
  });
  it('are listed without a name when Claude started them', async () => {
    save('x/1.jsonl', [wake('chan_a')]);
    expect((await knownConversations(root))[0]!.conversations[0]!.title).toBe('');
  });
  it('do not join a Claude project because someone only wrote about it', async () => {
    save('x/1.jsonl', [says(`ראיתי: ${JSON.stringify(snapshot('chan_a', 'חנות'))} וגם ${JSON.stringify(wake('chan_a'))}`)]);
    expect((await knownConversations(root)).map((g) => g.claudeProject)).toEqual([null]);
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
