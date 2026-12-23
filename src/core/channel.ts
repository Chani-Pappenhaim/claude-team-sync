import { createHash } from 'node:crypto';
import { UserError } from './errors.ts';

const MAX_PURPOSE = 250;
const MAX_NAME = 70;

export interface Channel {
  id: string;
  creator: string;
  createdAt: number;
  purpose: string;
  purposeSetBy: string;
}

const markOf = (projectId: string) => `team-sync [${createHash('sha256').update(projectId).digest('hex').slice(0, 24)}]`;

/** The channel description, which ties it to a project and lists the appointed leads. */
export function describeChannel(projectId: string, leads: string[]): string {
  const text = [markOf(projectId), ...(leads.length > 0 ? [`leads: ${leads.join(' ')}`] : [])].join(' ');
  if (text.length > MAX_PURPOSE) throw new UserError('There are too many team leads for one project.');
  return text;
}

/** Finds the project's channel. The oldest wins when there are several. */
export function channelOf(channels: Channel[], projectId: string): Channel | null {
  const matching = channels.filter((c) => c.purpose.startsWith(markOf(projectId)));
  return matching.sort((a, b) => a.createdAt - b.createdAt)[0] ?? null;
}

/** The channel's creator leads. Others lead only when the creator herself listed them. */
export function leadsOf({ creator, purpose, purposeSetBy }: Channel): string[] {
  const listed = purposeSetBy === creator ? (/ leads: ([\w ]+)$/.exec(purpose)?.[1]?.split(' ') ?? []) : [];
  return [...new Set([creator, ...listed])];
}

export function channelNameFor(projectName: string): string {
  const name = projectName.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, MAX_NAME);
  return `team-${name || 'project'}`;
}
