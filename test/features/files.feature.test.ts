import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DownloadFolder, readAttachment } from '../../src/adapters/attachments.ts';
import { Approvals, type Draft } from '../../src/app/approvals.ts';
import { isSecret, safeName } from '../../src/core/attachment.ts';
import { project, received, startTeam, temporaryFolder, type StartedTeam } from '../support/team.ts';

let team: StartedTeam;
let folder = '';
beforeEach(async () => {
  team = await startTeam();
  folder = temporaryFolder();
});
afterEach(() => team.slack.stop());

const make = (name: string, content = 'תוכן') => {
  const file = path.join(folder, name);
  fs.writeFileSync(file, content);
  return file;
};

describe('Feature: sending files', () => {
  it('Given two files for one teammate, When they are sent, Then only she receives them, in one message', async () => {
    await team.lea.messenger.sendFiles(['רחל'], 'הנה <!channel>', [readAttachment(make('א.txt', 'אחד')), readAttachment(make('b.png', 'two'))]);
    const [message] = await received(team.rachel);
    expect(message).toMatchObject({ text: 'הנה <!channel>', isPrivate: true, authorName: 'לאה' });
    expect(message!.files.map((f) => f.name)).toEqual(['א.txt', 'b.png']);
    expect(await received(team.sara)).toEqual([]);
    const contents = await Promise.all(message!.files.map(async (f) => Buffer.from(await team.rachel.chat.download(f)).toString()));
    expect(contents).toEqual(['אחד', 'two']);
  });

  it('Given a file for everyone without a text, Then the team sees it', async () => {
    await team.lea.messenger.sendFiles(['all'], '', [readAttachment(make('a.txt'))]);
    expect((await received(team.sara))[0]).toMatchObject({ text: '', isPrivate: false, files: [{ name: 'a.txt' }] });
  });

  it('Given an approved file, When its content changes before sending, Then nothing is sent', async () => {
    const { local, roster, messenger } = team.lea;
    const approvals = new Approvals({ local, project, roster, messenger });
    const file = make('a.txt', 'מה שאושר');
    const draft = (): Draft => ({ kind: 'message', to: ['רחל'], text: '', files: [readAttachment(file)] });
    const shown = await approvals.show(draft());
    expect(shown).toContain(`קבצים: a.txt (15 B, מתוך ${fs.realpathSync.native(folder)})`);
    expect(shown).toContain('נוסח: (בלי טקסט)');
    fs.writeFileSync(file, 'משהו אחר');
    expect(() => approvals.take(draft())).toThrow('Nothing was sent');
    fs.writeFileSync(file, 'מה שאושר');
    expect(approvals.take(draft())).toEqual(['URACHEL']);
  });

  it.each(['.env', '.env.local', 'prod.env', '.ENV', 'server.pem', 'id_rsa', 'id_ed25519.pub', '.npmrc', 'aws-credentials.json', 'secrets.yml', '.env.', '.env::$DATA', '.ssh/config', 'C:\\Users\\x\\.aws\\config', 'passwords.txt', 'סיסמאות.docx', 'token.json', 'my-service-account.json', 'production.env.bak', 'AuthKey_1.p8', '.docker/config.json'])(
    'Given %s, Then it counts as a secret', (name) => expect(isSecret(name)).toBe(true));
  it.each(['.env.example', 'environment.ts', 'keyboard.png', 'secretary.docx', 'a/env/b.txt', 'app.env.example', 'tokenizer.ts'])('Given %s, Then it may be sent', (name) => expect(isSecret(name)).toBe(false));

  it('Given a secret, a folder, an empty, missing or too large file, or a partial path, Then it is refused', () => {
    expect(() => readAttachment(make('.env'))).toThrow('passwords or keys');
    expect(() => readAttachment(folder)).toThrow('Folders cannot be sent');
    expect(() => readAttachment(make('empty.txt', ''))).toThrow('is empty');
    expect(() => readAttachment(path.join(folder, 'none.txt'))).toThrow('could not be opened');
    expect(() => readAttachment('a.txt')).toThrow('full path');
    expect(() => readAttachment('\\\\server\\share\\a.txt')).toThrow('another computer');
    expect(() => readAttachment('//server/share/a.txt')).toThrow('another computer');
    const large = make('large.bin');
    fs.truncateSync(large, 21 * 1024 * 1024);
    expect(() => readAttachment(large)).toThrow('too large');
  });

  it('Given a folder link that leads to secrets, Then what is behind it is refused', () => {
    fs.mkdirSync(path.join(folder, '.ssh'));
    fs.writeFileSync(path.join(folder, '.ssh', 'config'), 'x');
    fs.symlinkSync(path.join(folder, '.ssh'), path.join(folder, 'notes'), 'junction');
    expect(() => readAttachment(path.join(folder, 'notes', 'config'))).toThrow('passwords or keys');
  });
});

describe('Feature: opening files from teammates', () => {
  it('Given a file sent from Slack itself, When it is opened, Then it is saved under a harmless name', async () => {
    team.slack.typeFile(team.slack.channel, 'URACHEL', '..\\..\\CLAUDE.md', 'שלום', 'לעיון');
    const [message] = await received(team.sara);
    const [file] = await team.sara.messenger.filesOf(message!.id);
    const downloads = new DownloadFolder(path.join(folder, 'files'));
    expect(downloads.find(file!.id, file!.name)).toBeNull();
    const saved = downloads.save(file!.id, file!.name, await team.sara.chat.download(file!));
    expect(path.dirname(saved)).toBe(path.join(folder, 'files'));
    expect(path.basename(saved)).toMatch(/^F\d+-.*CLAUDE\.md$/);
    expect(fs.readFileSync(saved, 'utf8')).toBe('שלום');
    expect(downloads.find(file!.id, file!.name)).toBe(saved);
    expect(fs.readFileSync(`${saved}:Zone.Identifier`, 'utf8')).toContain('ZoneId=3');
    downloads.prune();
    expect(fs.existsSync(saved)).toBe(true);
    const old = Date.now() / 1000 - 31 * 86_400;
    fs.utimesSync(saved, old, old);
    downloads.prune();
    expect(fs.existsSync(saved)).toBe(false);
    downloads.clear();
    downloads.prune();
    expect(fs.existsSync(path.join(folder, 'files'))).toBe(false);
  });

  it('Given a file in a channel outside the project, Then it cannot be reached', async () => {
    const other = team.slack.addConversation('private_channel', 'other', 'URACHEL', ['URACHEL', 'USARA']);
    const { ts } = team.slack.typeFile(other, 'URACHEL', 'a.txt', 'x');
    await expect(team.sara.messenger.filesOf(`${other.id}-${ts}`)).rejects.toThrow('no message');
  });

  it('Given an address outside Slack, a file kept elsewhere or something else that came instead, Then nothing is opened and the connection is not passed on', async () => {
    const send = (more: object) => team.slack.typeFile(team.slack.channel, 'URACHEL', 'a.txt', 'x', '', more);
    send({ url_private_download: 'https://files.slack.com.evil.example/a' });
    send({ is_external: true });
    send({ size: 5 });
    send({ size: 30 * 1024 * 1024 });
    send({ mode: 'tombstone' });
    const files = (await received(team.sara)).map((m) => m.files);
    await expect(team.sara.chat.download(files[0]![0]!)).rejects.toThrow('not kept in Slack');
    await expect(team.sara.chat.download(files[1]![0]!)).rejects.toThrow('not kept in Slack');
    await expect(team.sara.chat.download(files[2]![0]!)).rejects.toThrow('Something else came');
    await expect(team.sara.chat.download(files[3]![0]!)).rejects.toThrow('too large');
    expect(files[4]).toEqual([]);
  });

  it('cleans names that hide what they are', () => {
    expect(safeName('photo\u202Egnp.exe')).toBe('photognp.exe');
    expect(safeName('a\n/b:c.txt. ')).toBe('a_b_c.txt');
    expect(safeName('')).toBe('file');
    expect(safeName(`${'x'.repeat(300)}.png`)).toBe(`${'x'.repeat(100)}.png`);
  });
});
