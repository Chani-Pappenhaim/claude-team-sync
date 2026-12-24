import { describe, expect, it } from 'vitest';
import { FileStore } from '../../src/adapters/file-store.ts';
import { connectionName, Workspaces } from '../../src/app/workspaces.ts';
import { computerOf, temporaryFolder } from '../support/team.ts';

describe('the connected workspaces', () => {
  it('take over the only one that an earlier version saved, with its connection', () => {
    const local = new FileStore(temporaryFolder());
    const { clientId: _, joinedAt: __, ...earlier } = computerOf('', 'ULEA').settings;
    local.write('settings', earlier);
    local.write('connection', { sealed: 'x' });
    const all = new Workspaces(local, '1.2');
    expect(all.list()).toEqual([{ ...earlier, clientId: '1.2', joinedAt: 0 }]);
    expect(local.read(connectionName('T1'))).toEqual({ sealed: 'x' });
    expect([local.read('settings'), local.read('connection')]).toEqual([null, null]);
    expect(all.list()).toHaveLength(1);
  });
  it('take the newest connection of an earlier version that is still running, and tell once that the records moved', () => {
    const local = new FileStore(temporaryFolder());
    const { clientId: _, joinedAt: __, ...earlier } = computerOf('', 'ULEA').settings;
    const all = new Workspaces(local, '1.2');
    local.write('connection', { sealed: 'unknown' });
    expect([all.list(), local.read('connection')]).toEqual([[], { sealed: 'unknown' }]);
    expect(all.takeMoved()).toBe(false);
    local.write('settings', earlier);
    all.list();
    expect([all.takeMoved(), all.takeMoved()]).toEqual([true, false]);
    local.write('connection', { sealed: 'renewed late' });
    all.list();
    expect(local.read(connectionName('T1'))).toEqual({ sealed: 'renewed late' });
    local.write('connection', { sealed: 'joined again' });
    local.write('settings', earlier);
    all.list();
    expect([local.read(connectionName('T1')), local.read('connection'), local.read('settings')]).toEqual([{ sealed: 'joined again' }, null, null]);
  });
  it('are listed by the time of joining, found and removed one by one', () => {
    const all = new Workspaces(new FileStore(temporaryFolder()), '1.2');
    const { settings } = computerOf('', 'ULEA');
    all.save({ ...settings, workspace: 'T2', joinedAt: 2 });
    all.save({ ...settings, workspace: 'T9', joinedAt: 1 });
    expect(all.list().map((s) => s.workspace)).toEqual(['T9', 'T2']);
    all.remove('T9');
    expect([all.find('T9'), all.find('T2')?.joinedAt]).toEqual([null, 2]);
  });
});
