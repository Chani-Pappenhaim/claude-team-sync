import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Attachment, Downloads } from '../app/ports.ts';
import { isSecret, MAX_FILE_BYTES, safeName } from '../core/attachment.ts';
import { UserError } from '../core/errors.ts';

const KEEP_MS = 30 * 24 * 60 * 60_000;

/** Reads a file that the user wants to send. Files that hold passwords or keys are refused. */
export function readAttachment(file: string): Attachment {
  if (!path.isAbsolute(file)) throw new UserError(`Give the full path of the file, not "${file}".`);
  // Such a path would reach another computer before the user approved anything.
  if (/^[\\/]{2}/.test(file)) throw new UserError('Files on another computer are not sent. Ask the user to copy the file to this computer first.');
  const refuse = () => new UserError(`${path.basename(file)} probably holds passwords or keys, so it is not sent. Do not send its content in another way.`);
  if (isSecret(file)) throw refuse();
  let real: string;
  let size: number;
  try {
    real = fs.realpathSync.native(file);
    const stat = fs.statSync(real);
    if (!stat.isFile()) throw new UserError(`${file} is not a file. Folders cannot be sent.`);
    size = stat.size;
  } catch (error) {
    throw error instanceof UserError ? error : new UserError(`The file ${file} could not be opened.`);
  }
  if (isSecret(real)) throw refuse();
  if (size === 0) throw new UserError(`${path.basename(file)} is empty.`);
  if (size > MAX_FILE_BYTES) throw new UserError(`${path.basename(file)} is too large. Up to ${MAX_FILE_BYTES / 1024 / 1024} MB can be sent.`);
  const bytes = fs.readFileSync(real);
  return { name: safeName(path.basename(real)), folder: path.dirname(real), bytes, fingerprint: createHash('sha256').update(bytes).digest('hex') };
}

/** Has Windows warn before it runs or fully opens the file, as with any download. */
function markAsReceived(file: string): void {
  if (process.platform !== 'win32') return;
  try {
    fs.writeFileSync(`${file}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n');
  } catch {
    // Some disks cannot keep the mark.
  }
}

/** Keeps files that teammates sent in one folder of this computer, for a limited time. */
export class DownloadFolder implements Downloads {
  private readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  find(id: string, name: string): string | null {
    const target = this.target(id, name);
    return fs.existsSync(target) ? target : null;
  }

  save(id: string, name: string, bytes: Uint8Array): string {
    fs.mkdirSync(this.folder, { recursive: true, mode: 0o700 });
    this.prune();
    const target = this.target(id, name);
    const temporary = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, bytes, { mode: 0o600 });
    fs.renameSync(temporary, target);
    markAsReceived(target);
    return target;
  }

  clear(): void {
    fs.rmSync(this.folder, { recursive: true, force: true });
  }

  /** The id comes first, so that no sender can choose a name that programs treat in a special way. */
  private target(id: string, name: string): string {
    return path.join(this.folder, `${id.replace(/\W/g, '')}-${safeName(name)}`);
  }

  /** Removes files that were kept long enough. */
  prune(): void {
    if (!fs.existsSync(this.folder)) return;
    for (const name of fs.readdirSync(this.folder)) {
      const file = path.join(this.folder, name);
      try {
        if (Date.now() - fs.statSync(file).mtimeMs > KEEP_MS) fs.rmSync(file, { force: true });
      } catch {
        // A file that is open in another program waits for the next time.
      }
    }
  }
}
