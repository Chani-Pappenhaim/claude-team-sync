import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { folderKey } from '../app/links.ts';

const PART_BYTES = 256 * 1024;
const RECENT_MS = 90 * 24 * 60 * 60_000;
const MAX_TITLE = 80;

export interface KnownConversation {
  id: string;
  title: string;
  usedAt: number;
}

export interface ConversationFolder {
  /** Null for conversations that were opened without a folder. */
  folder: string | null;
  /** Newest first. */
  conversations: KnownConversation[];
}

type Line = Record<string, unknown>;

/** The Claude app gives a conversation without a folder a technical one of its own. */
const NO_FOLDER = /[\\/]scratch-workspaces[\\/]/;

/** Reads a record, or only its beginning and end because it may be very large. */
function read(file: string, size: number, isWhole: boolean): Line[] {
  const handle = fs.openSync(file, 'r');
  try {
    const part = (from: number, length: number) => {
      const buffer = Buffer.alloc(length);
      return buffer.toString('utf8', 0, fs.readSync(handle, buffer, 0, length, from));
    };
    const text = isWhole || size <= 2 * PART_BYTES ? part(0, size) : `${part(0, PART_BYTES)}\n${part(size - PART_BYTES, PART_BYTES)}`;
    return text.split('\n').flatMap((line) => {
      try {
        const value: unknown = JSON.parse(line);
        return value && typeof value === 'object' ? [value as Line] : [];
      } catch {
        return [];
      }
    });
  } finally {
    fs.closeSync(handle);
  }
}

const textOf = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/** The first thing the person wrote, without notes that programs added. */
function firstRequest(lines: Line[]): string {
  for (const { type, isMeta, message } of lines) {
    if (type !== 'user' || isMeta) continue;
    const content = (message as { content?: unknown } | undefined)?.content;
    const texts = Array.isArray(content) ? content.map((c: { text?: unknown }) => textOf(c?.text)) : [textOf(content)];
    const written = texts.find((t) => t && !t.startsWith('<'));
    if (written) return written;
  }
  return '';
}

function titleOf(lines: Line[]): string {
  const last = (type: string, field: string) => textOf(lines.findLast((l) => l.type === type)?.[field]);
  return last('custom-title', 'customTitle') || last('ai-title', 'aiTitle') || firstRequest(lines);
}

/** A conversation may move between folders. Claude Code names the folder of its records after the current one. */
function folderOf(lines: Line[], file: string): string {
  const current = path.basename(path.dirname(file)).toLowerCase();
  const visited = lines.map((l) => textOf(l.cwd)).filter(Boolean);
  return visited.find((folder) => folder.replace(/[^a-z0-9]/gi, '-').toLowerCase() === current) ?? visited[0] ?? '';
}

function describe(file: string, { size, mtimeMs }: fs.Stats): (KnownConversation & { folder: string }) | null {
  const lines = read(file, size, false);
  const folder = folderOf(lines, file);
  const title = titleOf(lines) || titleOf(read(file, size, true));
  if (!folder || !title) return null;
  return { id: path.basename(file, '.jsonl'), folder, usedAt: mtimeMs, title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE)}…` : title };
}

/** Recent conversations of Claude Code on this computer, by folder. Nothing of them leaves the computer. */
export async function knownConversations(root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects')): Promise<ConversationFolder[]> {
  const folders = new Map<string | null, ConversationFolder>();
  const files = fs.existsSync(root) ? fs.globSync('*/*.jsonl', { cwd: root }).map((f) => path.join(root, f)) : [];
  const recent = files
    .flatMap((file) => {
      const stats = fs.statSync(file, { throwIfNoEntry: false });
      return stats && Date.now() - stats.mtimeMs < RECENT_MS ? [{ file, stats }] : [];
    })
    .sort((a, b) => b.stats.mtimeMs - a.stats.mtimeMs);
  for (const { file, stats } of recent) {
    let found: ReturnType<typeof describe>;
    try {
      found = describe(file, stats);
    } catch {
      continue;
    }
    if (!found) continue;
    const { folder: place, ...conversation } = found;
    const folder = NO_FOLDER.test(place) ? null : place;
    const key = folder && folderKey(folder);
    if (!folders.has(key)) folders.set(key, { folder, conversations: [] });
    folders.get(key)!.conversations.push(conversation);
  }
  return [...folders.values()];
}
