// Builds the folder that teammates receive, and a zip of it, under release/.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import path from 'node:path';
import { page } from '../src/adapters/join-pages.ts';

const root = path.join(import.meta.dirname, '..');
const release = path.join(root, 'release');
const folder = path.join(release, 'הצוות שלי');
const files = path.join(folder, 'files');

rmSync(release, { recursive: true, force: true });
mkdirSync(files, { recursive: true });
await cp(path.join(root, 'launcher', 'start.cmd'), path.join(folder, 'הצטרפות לצוות.cmd'));
for (const part of ['.claude-plugin', 'plugins']) await cp(path.join(root, part), path.join(files, part), { recursive: true });
writeFileSync(path.join(files, 'missing-node.html'), page('חסרה תוכנה אחת', `
  <p>כדי שתיאום הצוות יעבוד, צריך להתקין במחשב את <bdi>Node.js</bdi> בגרסה 22.19 ומעלה. זו התקנה רגילה, פעם אחת.</p>
  <a class="button" href="https://nodejs.org/en/download">הורדת Node.js</a>
  <p class="soft">אחרי ההתקנה, לוחצים שוב לחיצה כפולה על "הצטרפות לצוות".</p>`));
execFileSync('powershell', [
  '-NoProfile', '-Command',
  'Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory($env:PACK_FROM, $env:PACK_TO, 0, $true)',
], { env: { ...process.env, PACK_FROM: folder, PACK_TO: path.join(release, 'team-sync.zip') } });
console.log(folder);
