import type { Channel, Project } from '../core/channel.ts';
import type { Details } from '../core/message.ts';
import type { Person } from '../core/team.ts';

export interface ChatEntry {
  /** The time of sending, unique in its conversation and sortable as text. */
  ts: string;
  author: string;
  text: string;
  details: Details | null;
  /** The message this one answers in a thread, or null. */
  threadTs: string | null;
  /** Changes whenever the answers under this message change. Null when there are none. */
  thread: string | null;
}

/** The chat service that carries the team's messages, in private channels only. */
export interface TeamChat {
  myChannels(): Promise<Channel[]>;
  channel(id: string): Promise<Channel>;
  createChannel(name: string): Promise<Channel>;
  setPurpose(channel: string, purpose: string): Promise<void>;
  memberIds(conversation: string): Promise<string[]>;
  /** Null for an automated account. */
  person(id: string): Promise<Person | null>;
  people(): Promise<Person[]>;
  addToChannel(channel: string, people: string[]): Promise<void>;
  removeFromChannel(channel: string, person: string): Promise<void>;
  history(conversation: string, options: { since: string; limit: number }): Promise<{ entries: ChatEntry[]; hasMore: boolean }>;
  thread(conversation: string, ts: string): Promise<ChatEntry[]>;
  post(conversation: string, message: { text: string; details: Details; threadTs?: string }): Promise<ChatEntry>;
  remove(conversation: string, ts: string): Promise<void>;
}

/** Private data kept on this computer only. */
export interface LocalStore {
  read<T>(name: string): T | null;
  write(name: string, value: unknown): void;
  remove(name: string): void;
  names(folder: string): string[];
  /** Succeeds for one caller only, across all running programs. */
  claim(name: string): boolean;
  /** Runs the work while no other program runs work under the same name. */
  exclusive<T>(name: string, work: () => Promise<T>): Promise<T>;
  prune(folder: string): void;
}

/** Protects secrets so that only this user of this computer can open them. */
export interface Vault {
  protect(text: string): Promise<string>;
  reveal(sealed: string): Promise<string>;
}

/** One person in one Slack workspace. */
export interface Settings {
  workspace: string;
  /** The Slack app of this workspace. */
  clientId: string;
  joinedAt: number;
  workspaceName: string;
  user: string;
  name: string;
  windowsNotifications: boolean;
  /** The permissions that she was asked for and those that Slack gave. Missing after joining with an early version. */
  permissions?: { asked: string[]; given: string[] };
}

export type { Project };

/** A shared project together with the workspace it lives in. */
export interface PlacedProject extends Project {
  workspace: string;
}

/** The local folder name for one project in one workspace. */
export const scopeOf = (settings: Settings, project: Project) => `${settings.workspace}-${encodeURIComponent(project.id)}`;
