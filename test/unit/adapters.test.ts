import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import { projectIdOf } from '../../src/adapters/git.ts';
import { GitHubStore } from '../../src/adapters/github-store.ts';
import { nodeCrypto } from '../../src/adapters/node-crypto.ts';
import { FakeGitHub } from '../support/fake-github.ts';
import { temporaryFolder } from '../support/team.ts';

describe('project recognition', () => {
  it.each([
    'https://github.com/Team/App.git',
    'https://user:secret@github.com/team/app/',
    'git@github.com:team/app.git',
    'ssh://git@github.com:22/team/app',
  ])('gives %s the shared id', (remote) => expect(projectIdOf(remote)).toBe('github.com/team/app'));
  it.each(['', 'C:\\repos\\app', '../app', '/srv/app.git'])('has no id for %j', (remote) => expect(projectIdOf(remote)).toBeNull());
});

describe('encryption', () => {
  const [a, b] = [nodeCrypto.createKeys(), nodeCrypto.createKeys()];
  const box = nodeCrypto.encrypt('שלום', [{ login: 'a', encryptionKey: a.encryption.publicKey }], 'context');
  it('opens only for the addressee', () => {
    expect(nodeCrypto.decrypt(box, 'a', a.encryption.privateKey, 'context')).toBe('שלום');
    expect(nodeCrypto.decrypt(box, 'a', b.encryption.privateKey, 'context')).toBeNull();
    expect(nodeCrypto.decrypt(box, 'b', a.encryption.privateKey, 'context')).toBeNull();
  });
  it('does not open in another context or after a change', () => {
    expect(nodeCrypto.decrypt(box, 'a', a.encryption.privateKey, 'other')).toBeNull();
    const data = Buffer.from(box.data, 'base64');
    data[14]! ^= 1;
    expect(nodeCrypto.decrypt({ ...box, data: data.toString('base64') }, 'a', a.encryption.privateKey, 'context')).toBeNull();
  });
  it('checks signatures', () => {
    const signature = nodeCrypto.sign('text', a.signing.privateKey);
    expect(nodeCrypto.verify('text', signature, a.signing.publicKey)).toBe(true);
    expect(nodeCrypto.verify('text!', signature, a.signing.publicKey)).toBe(false);
    expect(nodeCrypto.verify('text', signature, b.signing.publicKey)).toBe(false);
    expect(nodeCrypto.verify('text', signature, 'broken')).toBe(false);
  });
});

describe('local files', () => {
  it('keeps, lists and claims', () => {
    const store = new FileStore(temporaryFolder());
    expect(store.read('folder/x')).toBeNull();
    expect(store.names('folder')).toEqual([]);
    store.write('folder/x', { a: 1 });
    expect(store.read('folder/x')).toEqual({ a: 1 });
    expect(store.names('folder')).toEqual(['folder/x']);
    expect([store.claim('c/1'), store.claim('c/1')]).toEqual([true, false]);
  });
  it('removes only files older than a month', () => {
    const folder = temporaryFolder();
    const store = new FileStore(folder);
    store.write('f/old', 1);
    store.write('f/new', 1);
    fs.utimesSync(path.join(folder, 'f', 'old.json'), 0, 0);
    store.prune('f');
    expect(store.names('f')).toEqual(['f/new']);
  });
});

describe('GitHub', () => {
  it('rejects a malformed repository name', () => {
    expect(() => new GitHubStore('a/b/../c', { signIn: async () => 'x' })).toThrow(/owner\/name/);
  });
  it('explains a failed sign-in, missing access and a lost connection', async () => {
    const github = new FakeGitHub();
    const api = await github.start();
    const as = (login: string) => new GitHubStore('team/messages', { api, signIn: async () => login });
    await expect(as('').whoAmI()).rejects.toThrow(/did not accept the sign-in/);
    await expect(as('stranger').info()).rejects.toThrow(/no access/);
    await github.stop();
    await expect(as('Lea').whoAmI()).rejects.toThrow(/could not be reached/);
  });
});
