import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { detectProject } from '../adapters/git.ts';
import type { Project } from '../app/ports.ts';

const claudeRecord = z.object({ projects: z.record(z.string(), z.unknown()).default({}) });

/** Shared projects that were opened in Claude Code on this computer. */
export async function knownProjects(record = path.join(os.homedir(), '.claude.json')): Promise<Project[]> {
  let folders: string[];
  try {
    folders = Object.keys(claudeRecord.parse(JSON.parse(fs.readFileSync(record, 'utf8'))).projects);
  } catch {
    return [];
  }
  const found = await Promise.all(folders.filter((f) => fs.existsSync(f)).map(detectProject));
  const unique = new Map(found.filter((p) => p !== null).map((p) => [p.id, p]));
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}
