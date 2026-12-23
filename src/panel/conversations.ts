import fs from 'node:fs';
import path from 'node:path';
import { claudeProjectIn, recordsFolder, type ClaudeProject } from '../adapters/claude-records.ts';
import { folderKey } from '../app/links.ts';

const PART_BYTES = 256 * 1024;
/** Marks of the lines that may name a conversation. */
const NAMING = /"type":"(?:user|custom-title|ai-title)"/;
const RECENT_MS = 90 * 24 * 60 * 60_000;
const MAX_TITLE = 80;

export interface KnownConversation {
  id: string;
  /** Empty when Claude started the conversation and did not name it. */
  title: string;
  usedAt: number;
}

/** Conversations that can be connected together: those of a Claude project, or the others in one folder. */
export interface ConversationGroup {
  claudeProject: ClaudeProject | null;
  /** Null for a Claude project, and for conversations that were opened without a folder. */
  folder: string | null;
  /** Newest first. */
  conversations: KnownConversation[];
}

type Line = Record<string, unknown>;

/** The Claude app gives a conversation without a folder a technical one of its own. */
const NO_FOLDER = /[\\/]scratch-workspaces[\\/]/;

/** Reads the beginning and the end of a record, which may be very large, or all the lines that may name it. */
function read(file: string, size: number, isForName = false): Line[] {
  const handle = fs.openSync(file, 'r');
  try {
    const part = (from: number, length: number) => {
      const buffer = Buffer.alloc(length);
      return buffer.toString('utf8', 0, fs.readSync(handle, buffer, 0, length, from));
    };
    const text = isForName || size <= 2 * PART_BYTES ? part(0, size) : `${part(0, PART_BYTES)}\n${part(size - PART_BYTES, PART_BYTES)}`;
    return text.split('\n').flatMap((line) => {
      if (isForName && !NAMING.test(line)) return [];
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

function describe(file: string, { size, mtimeMs }: fs.Stats): (KnownConversation & { folder: string; claudeProject: ClaudeProject | null }) | null {
  const lines = read(file, size);
  const folder = folderOf(lines, file);
  const claudeProject = claudeProjectIn(file);
  const title = titleOf(lines) || titleOf(read(file, size, true));
  if (!folder || (!title && !claudeProject)) return null;
  return { id: path.basename(file, '.jsonl'), folder, claudeProject, usedAt: mtimeMs, title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE)}…` : title };
}

/** Recent conversations of Claude Code on this computer, Claude projects first. Nothing of them leaves the computer. */
export async function knownConversations(root = recordsFolder()): Promise<ConversationGroup[]> {
  const projects = new Map<string, ConversationGroup & { claudeProject: ClaudeProject }>();
  const folders = new Map<string | null, ConversationGroup>();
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
    const { folder: place, claudeProject, ...conversation } = found;
    const folder = NO_FOLDER.test(place) ? null : place;
    const key = folder && folderKey(folder);
    // The folder is offered even when all its conversations belong to Claude projects.
    if (!folders.has(key)) folders.set(key, { claudeProject: null, folder, conversations: [] });
    if (claudeProject && !projects.has(claudeProject.id)) projects.set(claudeProject.id, { claudeProject, folder: null, conversations: [] });
    const group = claudeProject ? projects.get(claudeProject.id)! : folders.get(key)!;
    if (claudeProject?.name) projects.get(claudeProject.id)!.claudeProject.name ||= claudeProject.name;
    group.conversations.push(conversation);
  }
  return [...projects.values(), ...[...folders.values()].filter((f) => f.folder !== null || f.conversations.length > 0)];
}
