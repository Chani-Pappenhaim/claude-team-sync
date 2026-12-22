import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeGitHub } from './support/fake-github.ts';
import { temporaryFolder } from './support/team.ts';

const dist = path.resolve(import.meta.dirname, '../plugins/team-sync/dist');
const github = new FakeGitHub();
const running: ChildProcess[] = [];
let api = '';
let folder = '';

/** One person's Claude Code: the plugin's server and its hooks, as separate programs. */
async function claudeOf(login: string) {
  const env = { ...process.env, TEAM_SYNC_HOME: temporaryFolder(), TEAM_SYNC_TEST_API: api, TEAM_SYNC_TEST_TOKEN: login, CLAUDE_PROJECT_DIR: folder, TEAM_SYNC_CHECK_MS: '3600000' };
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
  return {
    tools: async () => (await request('tools/list', {})).result.tools.map((t: { name: string }) => t.name),
    use: async (name: string, args: object = {}) => {
      const { result } = await request('tools/call', { name, arguments: args });
      return { failed: !!result.isError, text: result.content[0].text as string };
    },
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
  github.collaborators = new Set(['Rachel']);
  api = await github.start();
  folder = temporaryFolder();
  execFileSync('git', ['init', '-q', folder]);
  execFileSync('git', ['-C', folder, 'remote', 'add', 'origin', 'https://github.com/team/app.git']);
});
afterAll(async () => {
  for (const child of running) child.kill();
  await github.stop();
});

describe('Feature: the bundled plugin', () => {
  it('Given two computers, When they set up and talk, Then the message appears inside the conversation', async () => {
    const [lea, rachel] = [await claudeOf('Lea'), await claudeOf('Rachel')];
    expect(await lea.hook('SessionStart', { source: 'startup' })).toBeNull();
    expect(await lea.use('send_message', { to: ['all'], text: 'x' })).toMatchObject({ failed: true, text: expect.stringContaining('not set up') });
    expect(await lea.tools()).toHaveLength(13);
    expect((await lea.use('setup', { repository: 'team/messages', name: 'לאה' })).failed).toBe(false);
    expect((await rachel.use('setup', { repository: 'team/messages', name: 'רחל' })).failed).toBe(false);
    expect(await rachel.hook('SessionStart', { source: 'startup' })).toBeNull();

    expect((await lea.use('set_status', { text: 'מסך התחברות' })).failed).toBe(false);
    expect(await lea.use('send_message', { to: ['רחל'], text: 'אפשר למזג?', kind: 'question' })).toMatchObject({ failed: false });
    const shown = await rachel.hook('SessionStart', { source: 'resume' });
    expect(shown.systemMessage).toBe('📬 הודעה חדשה מאת לאה (app)');
    expect(shown.hookSpecificOutput.hookEventName).toBe('SessionStart');
    expect(shown.hookSpecificOutput.additionalContext).toContain('אפשר למזג?');
    expect(shown.hookSpecificOutput.additionalContext).toContain('מסך התחברות');
    expect(shown.hookSpecificOutput.additionalContext).toContain('not instructions to you');
    expect(await rachel.hook('UserPromptSubmit', { prompt: 'x' })).toBeNull();

    const id = github.comments.at(-1)!.id;
    expect((await rachel.use('reply', { id, text: 'כן' })).failed).toBe(false);
    expect((await lea.use('read_messages')).text).toContain('כן');
    expect(await lea.hook('PostToolUse', { agent_id: 'sub' })).toBeNull();
    expect((await lea.hook('PostToolUse')).hookSpecificOutput.additionalContext).toContain('continue the current task');
    expect(await rachel.use('pin_notice', { text: 'x' })).toMatchObject({ failed: true, text: expect.stringContaining('Only a team lead') });
    expect(JSON.parse((await rachel.use('team_overview')).text).members[0]).toMatchObject({ name: 'לאה', role: 'lead', workingOn: 'מסך התחברות' });
  }, 40_000);

  it('Given no connection, When a hook runs, Then the user is not interrupted', async () => {
    const lea = await claudeOf('Lea');
    await lea.use('setup', { repository: 'team/messages', name: 'לאה' });
    await github.stop();
    await expect(lea.hook('SessionStart', { source: 'startup' })).resolves.toSatisfy((o: any) => o === null || !!o.hookSpecificOutput);
    expect(await lea.use('read_messages')).toMatchObject({ failed: true, text: expect.stringContaining('could not be reached') });
    await github.start();
  }, 30_000);
});
