import type { SealedBox, StoredEntry } from '../core/message.ts';

export interface StoreInfo {
  isPrivate: boolean;
  /** The login of a personal owner, or null when an organization owns the store. */
  personalOwner: string | null;
  canManage: boolean;
}

/** The shared place where the team's entries are kept. */
export interface TeamStore {
  whoAmI(): Promise<string>;
  info(): Promise<StoreInfo>;
  registrations(): Promise<StoredEntry[]>;
  register(body: string, existingId?: number): Promise<void>;
  leads(): Promise<string[] | null>;
  saveLeads(logins: string[]): Promise<void>;
  messages(project: string, since: string): Promise<StoredEntry[]>;
  append(project: string, body: string): Promise<StoredEntry>;
  remove(id: number): Promise<void>;
  addPerson(login: string): Promise<void>;
  removePerson(login: string): Promise<void>;
}

export interface Keys {
  encryption: { publicKey: string; privateKey: string };
  signing: { publicKey: string; privateKey: string };
}

export interface Cryptography {
  createKeys(): Keys;
  encrypt(text: string, recipients: { login: string; encryptionKey: string }[], context: string): SealedBox;
  decrypt(box: SealedBox, login: string, privateKey: string, context: string): string | null;
  sign(content: string, privateKey: string): string;
  verify(content: string, signature: string, publicKey: string): boolean;
}

/** Private data kept on this computer only. */
export interface LocalStore {
  read<T>(name: string): T | null;
  write(name: string, value: unknown): void;
  names(folder: string): string[];
  /** Succeeds for one caller only, across all running programs. */
  claim(name: string): boolean;
  prune(folder: string): void;
}

export interface Settings {
  repository: string;
  login: string;
  name: string;
}

export interface Project {
  id: string;
  name: string;
}
