// Builds the installer that teammates download, under release/.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const compiler = [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'), process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
  .filter(Boolean).map((folder) => path.join(folder, 'Inno Setup 6', 'ISCC.exe')).find(existsSync);
if (!compiler) throw new Error('Inno Setup 6 is needed: https://jrsoftware.org/isdl.php');

const { version } = JSON.parse(readFileSync(path.join(root, 'plugins/team-sync/.claude-plugin/plugin.json'), 'utf8'));
rmSync(path.join(root, 'release'), { recursive: true, force: true });
// People see the version without the number of the build.
execFileSync(compiler, ['/Q', `/DVersion=${version.split('.').slice(0, 3).join('.')}`, ...process.argv.slice(2), path.join(root, 'installer', 'setup.iss')], { stdio: 'inherit' });
