import { randomBytes } from 'node:crypto';
import { UserError } from './errors.ts';

const MAX_PURPOSE = 250;
const MAX_NAME = 50;
const DESCRIPTION = /^team-sync \[([0-9a-f]{24})\] "([^"]+)"(?: leads: ([\w ]+))?$/;

export interface Channel {
  id: string;
  creator: string;
  createdAt: number;
  purpose: string;
  purposeSetBy: string;
}

export interface Project {
  id: string;
  name: string;
}

/** A new shared project. Its name is free text, and its id is what ties everything together. */
export function newProject(name: string): Project {
  const clean = name.replace(/[\p{C}"<>&]+/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) throw new UserError('The project needs a name.');
  if (clean.length > MAX_NAME) throw new UserError(`The project name is too long. Up to ${MAX_NAME} characters.`);
  return { id: randomBytes(12).toString('hex'), name: clean };
}

/** The channel description, which names the project and lists the appointed leads. */
export function describeChannel({ id, name }: Project, leads: string[]): string {
  const text = `team-sync [${id}] "${name}"${leads.length > 0 ? ` leads: ${leads.join(' ')}` : ''}`;
  if (text.length > MAX_PURPOSE) throw new UserError('There are too many team leads for one project.');
  return text;
}

/** The description of a private channel for some of the project's team. */
export const describeRoom = ({ id, name }: Project) => `team-sync private [${id}] "${name}"`;

function projectOf({ purpose }: Channel): Project | null {
  const [, id, name] = DESCRIPTION.exec(purpose) ?? [];
  return id && name ? { id, name } : null;
}

/** Finds the project's channel. The oldest wins when there are several. */
export function channelOf(channels: Channel[], projectId: string): Channel | null {
  const matching = channels.filter((c) => projectOf(c)?.id === projectId);
  return matching.sort((a, b) => a.createdAt - b.createdAt)[0] ?? null;
}

/** The shared projects behind these channels, by name. */
export function projectsIn(channels: Channel[]): Project[] {
  const oldestFirst = [...channels].sort((a, b) => a.createdAt - b.createdAt).map(projectOf).filter((p) => p !== null);
  const unique = oldestFirst.filter((p, at) => oldestFirst.findIndex((other) => other.id === p.id) === at);
  return unique.sort((a, b) => a.name.localeCompare(b.name, 'he'));
}

/** The channel's creator leads. Others lead only when the creator herself listed them. */
export function leadsOf({ creator, purpose, purposeSetBy }: Channel): string[] {
  const listed = purposeSetBy === creator ? (DESCRIPTION.exec(purpose)?.[3]?.split(' ') ?? []) : [];
  return [...new Set([creator, ...listed])];
}

export function channelNameFor(projectName: string): string {
  const name = projectName.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
  return `team-${name || 'project'}`;
}

/** A name for a private channel between a few people. Slack allows up to 80 characters. */
export function roomNameFor(start: string, handles: string[]): string {
  return [start, ...handles.map((h) => h.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-'))].join('-').slice(0, 70);
}
