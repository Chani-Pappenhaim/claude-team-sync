import path from 'node:path';

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_NAME = 100;

/** A file that arrived with a message. */
export interface SharedFile {
  id: string;
  name: string;
  size: number;
  /** Where the chat service keeps it, or null when it is kept elsewhere. */
  url: string | null;
}

const SECRET_NAMES = [
  /^\.env(?!\.(?:example|sample|template)$)/, /[^.]\.env(?:$|\.(?!example$|sample$|template$))/, /\.(?:pem|p8|key|pfx|p12|ppk|kdbx|jks|keystore)$/, /^id_(?:rsa|dsa|ecdsa|ed25519)/,
  /^\.(?:npmrc|netrc|pgpass|git-credentials|pypirc)$/, /^_netrc$/, /credentials/, /passwords?/, /סיסמ/, /^(?:auth|access)?[-_]?tokens?\./, /service[-_]?account/, /^\.claude\.json$/, /^client_secret/, /^secrets?\./,
];
const SECRET_FOLDERS = ['.ssh', '.aws', '.azure', '.gnupg', '.kube', '.docker', '.claude-team-sync'];

/** Whether a file probably holds passwords or keys, judged by where it is and what it is called. */
export function isSecret(file: string): boolean {
  const parts = file.toLowerCase().split(/[\\/]/);
  // Windows ignores dots and spaces at the end, and reads what follows a colon as a hidden part of the same file.
  const name = parts.pop()!.split(':')[0]!.replace(/[. ]+$/, '');
  return SECRET_NAMES.some((pattern) => pattern.test(name)) || parts.some((folder) => SECRET_FOLDERS.includes(folder));
}

/** A name that is safe to show and to save: no folders, hidden characters or characters that change the writing direction. */
export function safeName(raw: string): string {
  const name = raw
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/[. ]+$/, '')
    .trim();
  const { name: stem, ext } = path.parse(name || 'file');
  return stem.slice(0, MAX_NAME) + ext.slice(0, 20);
}

export const isImage = (name: string) => /\.(?:png|jpe?g|gif|webp|bmp|heic|svg|tiff?)$/i.test(name);

export function describeSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
