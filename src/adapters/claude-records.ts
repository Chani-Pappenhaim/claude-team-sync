import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** A project in Claude itself, which holds several conversations. It is not a project that the team shares. */
export interface ClaudeProject {
  id: string;
  name: string;
}

const HEAD_BYTES = 1024 * 1024;
/** Written by Claude Code itself. Quotes inside anything that a person or a tool wrote look different in the record. */
const DESCRIPTION = /Project: \\"([^\n]{0,300}?)\\" \(id: `(chan_\w+)`\)/;
const DESCRIBED = '"type":"prompt_snapshot"';
const WAKE_UP = /"content":"<wake [^\n]{0,400}?<project id=\\"(chan_\w+)\\"/;

export const recordsFolder = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');

/** Finds the Claude project of a conversation from the beginning of its record. */
export function claudeProjectIn(file: string): ClaudeProject | null {
  const handle = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(Math.min(HEAD_BYTES, fs.fstatSync(handle).size));
    fs.readSync(handle, buffer, 0, buffer.length, 0);
    // Most conversations have no Claude project, and searching the bytes is much faster than decoding them.
    if (!buffer.includes('(id: `chan_') && !buffer.includes('<project id=')) return null;
    const head = buffer.toString('utf8');
    const described = head.split('\n').find((line) => line.includes(DESCRIBED) && line.includes('(id: `chan_'));
    const [, name, id = WAKE_UP.exec(head)?.[1]] = (described && DESCRIPTION.exec(described)) || [];
    return id ? { id, name: name?.replace(/\\+"/g, '"') ?? '' } : null;
  } finally {
    fs.closeSync(handle);
  }
}

/** The Claude project that a conversation belongs to, or null. */
export function claudeProjectOf(conversation: string, root = recordsFolder()): string | null {
  if (!/^[\w-]+$/.test(conversation) || !fs.existsSync(root)) return null;
  try {
    const [file] = fs.globSync(`*/${conversation}.jsonl`, { cwd: root });
    return file ? (claudeProjectIn(path.join(root, file))?.id ?? null) : null;
  } catch {
    return null;
  }
}
