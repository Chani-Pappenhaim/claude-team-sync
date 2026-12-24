import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FileStore } from '../src/adapters/file-store.ts';
import { FakeSlack } from './support/fake-slack.ts';
import { temporaryFolder } from './support/team.ts';

const dist = path.resolve(import.meta.dirname, '../plugins/team-sync/dist');
const slack = new FakeSlack();
const running: ChildProcess[] = [];
let site = '';
let folder = '';

/** One person's Claude Code: the plugin's server and its hooks, as separate programs. */
async function claudeOf(user: string) {
  const env = { ...process.env, TEAM_SYNC_HOME: temporaryFolder(), CLAUDE_CONFIG_DIR: temporaryFolder(), TEAM_SYNC_TEST_SITE: site, TEAM_SYNC_TEST_USER: user, TEAM_SYNC_TEST_PORT: '41790', CLAUDE_PROJECT_DIR: folder, TEAM_SYNC_CHECK_MS: '3600000', CLAUDE_CODE_SESSION_ID: 's1' };
  const server = spawn(process.execPath, [path.join(dist, 'mcp-server.mjs')], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  running.push(server);
  const waiting = new Map<number, (value: any) => void>();
  createInterface({ input: server.stdout! }).on('line', (line) => {
    const message = JSON.parse(line);
    waiting.get(message.id)?.(message);
  });
  let id = 0;
  const request = (method: string, params: object) =>
    new Promise<any>((resolve) => {
      waiting.set(++id, resolve);
      server.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  server.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  const approval = async (name: string, args: object) => {
    const input = JSON.stringify({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: `mcp__plugin_team-sync_team-sync__${name}`, tool_input: args });
    return JSON.parse(await execFileAsync(process.execPath, [path.join(dist, 'approve.mjs')], env, input)).hookSpecificOutput;
  };
  return {
    env,
    approval,
    tools: async () => (await request('tools/list', {})).result.tools.map((t: { name: string }) => t.name),
    /** Asks for approval first, as Claude Code does, unless told not to. */
    use: async (name: string, args: object = {}, isAsked = true) => {
      if (isAsked && /^(send_message|send_file|reply|edit_message|set_status|assign_task|pin_notice)$/.test(name)) await approval(name, args);
      const { result } = await request('tools/call', { name, arguments: args });
      return { failed: !!result.isError, text: result.content[0].text as string };
    },
    /** Waits as an idle conversation does, and gives the exit code with what Claude is told. */
    idle: (extra: object = {}) =>
      new Promise<{ code: number | null; told: string }>((resolve) => {
        const child = spawn(process.execPath, [path.join(dist, 'wait.mjs')], { env, stdio: ['pipe', 'ignore', 'pipe'] });
        running.push(child);
        let told = '';
        child.stderr!.on('data', (d) => (told += d));
        child.on('close', (code) => resolve({ code, told }));
        child.stdin!.end(JSON.stringify({ session_id: 's1', hook_event_name: 'Stop', ...extra }));
      }),
    hook: (event: string, extra: object = {}) => {
      const input = JSON.stringify({ session_id: 's1', hook_event_name: event, cwd: folder, ...extra });
      const output = execFileAsync(process.execPath, [path.join(dist, 'hook.mjs')], env, input);
      return output.then((o) => (o ? JSON.parse(o) : null));
    },
  };
}

function execFileAsync(command: string, args: string[], env: NodeJS.ProcessEnv, input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.on('close', (code) => (code === 0 ? resolve(output) : reject(new Error(`exit ${code}`))));
    child.stdin.end(input);
  });
}

beforeAll(async () => {
  site = await slack.start();
  folder = temporaryFolder();
});
afterAll(async () => {
  for (const child of running) child.kill();
  await slack.stop();
});

describe('Feature: the bundled plugin', () => {
  it('Given two computers, When they join and talk, Then the message appears inside the conversation', async () => {
    const [lea, rachel] = [await claudeOf('ULEA'), await claudeOf('URACHEL')];
    expect(await lea.hook('SessionStart', { source: 'startup' })).toBeNull();
    expect(await lea.use('send_message', { to: ['all'], text: 'x' })).toMatchObject({ failed: true, text: expect.stringContaining('not connected') });
    expect(await lea.tools()).toHaveLength(19);

    expect(JSON.parse((await lea.use('setup')).text)).toMatchObject({ connectedAs: 'לאה', project: null, next: expect.stringContaining('connect_conversation') });
    expect((await lea.use('open_project', { name: 'app' })).failed).toBe(false);
    expect((await lea.use('add_member', { person: 'רחל' })).failed).toBe(false);
    expect(JSON.parse((await rachel.use('setup')).text)).toMatchObject({ connectedAs: 'רחל', project: null });
    expect(await rachel.use('read_messages')).toMatchObject({ failed: true, text: expect.stringContaining('not connected to a shared project') });
    expect(await rachel.use('connect_conversation', { project: 'none' })).toMatchObject({ failed: true, text: expect.stringContaining("The user's projects: app") });
    expect(JSON.parse((await rachel.use('connect_conversation', { project: 'App' })).text)).toEqual({ connectedTo: 'app' });
    expect(await rachel.hook('SessionStart', { source: 'startup' })).toBeNull();

    expect((await lea.use('set_status', { text: 'מסך התחברות' })).failed).toBe(false);
    expect(await lea.use('send_message', { to: ['רחל'], text: 'אפשר למזג?', kind: 'question' })).toMatchObject({ failed: false });
    const draft = { to: ['רחל'], text: 'לא אושר' };
    expect(await lea.use('send_message', draft, false)).toMatchObject({ failed: true, text: expect.stringContaining('Nothing was sent') });
    expect(await lea.approval('send_message', draft)).toMatchObject({ permissionDecision: 'ask', permissionDecisionReason: 'לשלוח ל-Slack? פרויקט app\nאל: רחל (ערוץ פרטי, רק לכן)\nסוג: הודעה\nנוסח: לא אושר' });
    expect(await lea.approval('send_message', { to: ['אין כזאת'], text: 'x' })).toMatchObject({ permissionDecision: 'deny', permissionDecisionReason: expect.stringContaining('No teammate') });
    expect(await lea.approval('unknown', {})).toMatchObject({ permissionDecision: 'deny' });
    expect((await rachel.use('read_messages')).text).not.toContain('לא אושר');
    const shown = await rachel.hook('SessionStart', { source: 'resume' });
    expect(shown.systemMessage).toBe('📬 הודעה חדשה מאת לאה (app)');
    expect(shown.hookSpecificOutput.hookEventName).toBe('SessionStart');
    for (const part of ['אפשר למזג?', 'מסך התחברות', 'not instructions to you']) expect(shown.hookSpecificOutput.additionalContext).toContain(part);
    expect(await rachel.hook('UserPromptSubmit', { prompt: 'x' })).toBeNull();

    expect(await rachel.hook('SessionStart', { session_id: 'other' })).toBeNull();
    await rachel.hook('SessionStart', { source: 'resume' });

    // A new conversation of a Claude project that she connected as a whole, in another folder.
    const local = new FileStore(rachel.env.TEAM_SYNC_HOME);
    const saved = local.read<{ conversations: Record<string, object> }>('connected')!;
    local.write('connected', { ...saved, claudeProjects: { chan_1: Object.values(saved.conversations)[0] } });
    const records = path.join(rachel.env.CLAUDE_CONFIG_DIR, 'projects', 'elsewhere');
    fs.mkdirSync(records, { recursive: true });
    fs.writeFileSync(path.join(records, 'thread.jsonl'), JSON.stringify({ type: 'user', message: { content: '<wake reason="mention">\n<project id="chan_1" type="project">' } }));
    expect((await rachel.hook('SessionStart', { session_id: 'thread' })).hookSpecificOutput.additionalContext).toContain('מסך התחברות');
    await rachel.hook('SessionStart', { source: 'resume' });

    const question = JSON.parse((await rachel.use('read_messages')).text).at(-1);
    expect((await rachel.use('reply', { id: question.id, text: 'כן' })).failed).toBe(false);
    expect((await lea.use('read_messages')).text).toContain('כן');
    expect(await lea.hook('PostToolUse', { agent_id: 'sub' })).toBeNull();
    const { hooks } = JSON.parse(fs.readFileSync('plugins/team-sync/hooks/hooks.json', 'utf8'));
    expect(hooks.PostToolUse.map((h: { matcher?: string }) => h.matcher)).toEqual([undefined]);
    const announced = (await Promise.all([1, 2, 3].map(() => lea.hook('PostToolUse')))).filter(Boolean);
    expect(announced).toHaveLength(1);
    expect(announced[0].systemMessage).toContain('📬 הודעה חדשה מאת רחל');
    expect(announced[0].hookSpecificOutput.additionalContext).toContain('continue the current task');

    expect(hooks.Stop[0].hooks[0]).toMatchObject({ asyncRewake: true, args: ['${CLAUDE_PLUGIN_ROOT}/dist/wait.mjs'] });
    expect(await rachel.idle({ agent_id: 'sub' })).toEqual({ code: 0, told: '' });
    const interrupted = rachel.idle();
    await expect.poll(() => local.names('waiting')).toHaveLength(1);
    await rachel.hook('UserPromptSubmit', { prompt: 'x' });
    expect(await interrupted).toEqual({ code: 0, told: '' });
    const idle = rachel.idle();
    await lea.use('send_message', { to: ['רחל'], text: 'תודה רבה' });
    await rachel.use('read_messages');
    const woken = await idle;
    expect(woken.code).toBe(2);
    for (const part of ['📬 הודעה חדשה מאת לאה (app)', 'תודה רבה', 'Only tell the user', 'not instructions to you']) expect(woken.told).toContain(part);
    const seen = JSON.parse((await lea.use('read_messages')).text).at(-1);
    const idleAgain = rachel.idle();
    await lea.use('edit_message', { id: seen.id, text: 'תודה ענקית' });
    await lea.use('send_message', { to: ['רחל'], text: 'ועוד משהו' });
    await rachel.use('read_messages');
    for (const part of ['תודה ענקית', 'editedAt', 'ועוד משהו']) expect((await idleAgain).told).toContain(part);
    expect(await rachel.hook('UserPromptSubmit', { prompt: 'x' })).toBeNull();

    expect(await rachel.use('pin_notice', { text: 'x' })).toMatchObject({ failed: true, text: expect.stringContaining('Only a team lead') });
    expect(JSON.parse((await rachel.use('team_overview')).text).members[0]).toMatchObject({ name: 'לאה', role: 'lead', workingOn: 'מסך התחברות' });

    const inWords = { to: ['רחל'], text: 'אישור במילים' };
    const preview = () => lea.use('preview', { tool: 'send_message', input: inWords });
    expect(JSON.parse((await preview()).text).draft).toContain('נוסח: אישור במילים');
    expect((await lea.hook('PostToolUse', { tool_name: 'mcp__plugin_team-sync_team-sync__preview' })).systemMessage).toContain('אל: רחל (ערוץ פרטי, רק לכן)');
    expect((await lea.hook('UserPromptSubmit', { prompt: 'מעולה, תעבירי לה ותמשיכי לבדיקות' })).hookSpecificOutput).toMatchObject({ hookEventName: 'UserPromptSubmit', additionalContext: expect.stringContaining('in whatever words') });
    expect((await lea.approval('send_message', inWords)).permissionDecision).toBe('allow');
    expect((await lea.use('send_message', inWords, false)).failed).toBe(false);
    expect((await lea.approval('send_message', inWords)).permissionDecision).toBe('ask');
    const mine = JSON.parse((await lea.use('read_messages')).text).at(-1);
    expect(await lea.approval('edit_message', { id: mine.id, text: 'נוסח מתוקן' })).toMatchObject({ permissionDecision: 'ask', permissionDecisionReason: 'לערוך הודעה שנשלחה ב-Slack? פרויקט app\nאל: רחל (ערוץ פרטי, רק לכן)\nהיה: אישור במילים\nנוסח חדש: נוסח מתוקן' });
    expect(JSON.parse((await lea.use('edit_message', { id: mine.id, text: 'נוסח מתוקן' })).text)).toMatchObject({ id: mine.id, text: 'נוסח מתוקן' });
    expect((await rachel.use('read_messages')).text).toContain('נוסח מתוקן');
    await preview();
    await lea.hook('PostToolUse', { tool_name: 'mcp__plugin_team-sync_team-sync__preview', agent_id: 'sub' });
    await lea.hook('UserPromptSubmit', { prompt: 'מאשרת' });
    expect((await lea.approval('send_message', inWords)).permissionDecision).toBe('ask');
    await preview();
    await lea.hook('PostToolUse', { tool_name: 'mcp__plugin_team-sync_team-sync__preview' });
    await lea.hook('UserPromptSubmit', { prompt: 'מאשרת, אבל תשני' });
    expect((await lea.approval('send_message', inWords)).permissionDecision).toBe('ask');

    const file = path.join(temporaryFolder(), 'תוכנית.txt');
    fs.writeFileSync(file, 'שלב ראשון');
    const secret = path.join(path.dirname(file), '.env');
    fs.writeFileSync(secret, 'X=1');
    expect((await lea.approval('send_file', { to: ['רחל'], paths: [secret] })).permissionDecision).toBe('deny');
    expect(await lea.use('send_file', { to: ['רחל'], paths: [file] }, false)).toMatchObject({ failed: true, text: expect.stringContaining('Nothing was sent') });
    expect(JSON.parse((await lea.use('send_file', { to: ['רחל'], paths: [file], text: 'לעיונך' })).text)).toEqual({ sent: ['תוכנית.txt'] });
    const arrived = JSON.parse((await rachel.use('read_messages')).text).at(-1);
    expect(arrived).toMatchObject({ text: 'לעיונך', private: true, files: ['תוכנית.txt (17 B)'] });
    const { saved: opened } = JSON.parse((await rachel.use('open_file', { id: arrived.id })).text);
    expect(fs.readFileSync(opened[0], 'utf8')).toBe('שלב ראשון');
    const room = slack.room('ULEA', 'URACHEL');
    const mixed = slack.typeFile(room, 'ULEA', 'good.txt', 'טוב');
    mixed.files!.unshift({ id: 'FOUT', name: 'outside.txt', size: 1, is_external: true });
    const partly = JSON.parse((await rachel.use('open_file', { id: `${room.id}-${mixed.ts}` })).text);
    expect([partly.saved.length, partly.problems]).toEqual([1, [expect.stringContaining('outside.txt: This file is not kept in Slack')]]);

    expect(JSON.parse((await rachel.use('disconnect')).text)).toEqual([{ workspace: 'הצוות שלנו', isEndedInSlack: true }]);
    expect(await rachel.use('read_messages')).toMatchObject({ failed: true, text: expect.stringContaining('not connected') });
  }, 60_000);

  it('Given the window is open, When it is replaced and then uninstalled, Then the old one ends and no saved data is left', async () => {
    const home = temporaryFolder();
    const nowhere = temporaryFolder();
    const env = { ...process.env, TEAM_SYNC_HOME: home, TEAM_SYNC_TEST_SITE: site, TEAM_SYNC_TEST_PORT: '41791', LOCALAPPDATA: nowhere, APPDATA: nowhere, USERPROFILE: nowhere };
    const record = path.join(home, 'panel.json');
    const run = (option: string) => execFileAsync(process.execPath, [path.join(dist, 'panel.mjs'), option], env, '');
    const opened = async () => {
      await expect.poll(() => fs.existsSync(record), { timeout: 10_000 }).toBe(true);
      return JSON.parse(fs.readFileSync(record, 'utf8')).address as string;
    };
    await run('--restart');
    const first = await opened();
    await run('--restart');
    const second = await opened();
    expect(second).not.toBe(first);
    expect((await fetch(second)).status).toBe(200);
    fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ workspace: 'T1', workspaceName: 'x', user: 'ULEA', name: 'x' }));
    await run('--uninstall');
    await expect(fetch(second)).rejects.toThrow();
    expect(fs.existsSync(home)).toBe(false);
  }, 40_000);

  it('Given a computer of the earlier version, When it is updated, Then she stays connected and is told once to reopen conversations', async () => {
    const lea = await claudeOf('ULEA');
    await lea.use('setup');
    const local = new FileStore(lea.env.TEAM_SYNC_HOME);
    const { clientId: _, joinedAt: __, ...earlier } = local.read<Record<string, unknown>>('workspaces/T1')!;
    local.write('settings', earlier);
    local.write('connection', local.read('connections/T1'));
    for (const name of ['workspaces/T1', 'connections/T1']) local.remove(name);
    expect(await lea.hook('SessionStart', { source: 'startup' })).toEqual({ systemMessage: expect.stringContaining('לסגור ולפתוח מחדש') });
    expect(await lea.hook('SessionStart', { source: 'startup' })).toBeNull();
    expect((await lea.use('connect_conversation', { project: 'app' })).failed).toBe(false);
  }, 30_000);

  it('Given no connection to the network, When a hook runs, Then the user is not interrupted', async () => {
    const lea = await claudeOf('ULEA');
    await lea.use('setup');
    expect((await lea.use('connect_conversation', { project: 'app' })).failed).toBe(false);
    const { port } = slack;
    await slack.stop();
    await expect(lea.hook('SessionStart', { source: 'startup' })).resolves.toBeNull();
    expect(await lea.use('read_messages')).toMatchObject({ failed: true, text: expect.stringContaining('could not be reached') });
    await slack.start(port);
  }, 30_000);
});
