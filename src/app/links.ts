import path from 'node:path';
import type { LocalStore, Project } from './ports.ts';

/** One conversation in Claude Code. The id is null when Claude Code did not tell it. */
export interface Conversation {
  id: string | null;
  folder: string;
}

interface Saved {
  conversations: Record<string, Project>;
  folders: Record<string, Project>;
}

export interface Choice {
  conversations: string[];
  folders: string[];
}

const WORKTREE = /[\\/]\.claude[\\/]worktrees[\\/][^\\/]+$/;

/** Gives every spelling of a folder one form. A work copy that Claude made counts as its original folder. */
export function folderKey(folder: string): string {
  const full = path.resolve(folder).replace(WORKTREE, '');
  return process.platform === 'win32' ? full.toLowerCase() : full;
}

/** Remembers, on this computer only, which conversations belong to which shared project. */
export class ConversationLinks {
  private readonly local: LocalStore;
  private readonly name: string;

  constructor(local: LocalStore, workspace: string) {
    this.local = local;
    this.name = `links/${workspace}`;
  }

  /** A choice made for the conversation itself wins over one made for its folder. */
  projectOf({ id, folder }: Conversation): Project | null {
    const { conversations, folders } = this.saved();
    return (id && conversations[id]) || folders[folderKey(folder)] || null;
  }

  /** The project chosen for a whole folder, with its future conversations. */
  projectOfFolder(folder: string): Project | null {
    return this.saved().folders[folderKey(folder)] ?? null;
  }

  projectOfConversation(id: string): Project | null {
    return this.saved().conversations[id] ?? null;
  }

  chosenFor(project: Project): Choice {
    const of = (links: Record<string, Project>) => Object.keys(links).filter((key) => links[key]!.id === project.id);
    const { conversations, folders } = this.saved();
    return { conversations: of(conversations), folders: of(folders) };
  }

  /** Makes the chosen ones belong to the project, and disconnects those that were offered and not chosen. */
  choose(project: Project, chosen: Choice, offered: Choice): void {
    const saved = this.saved();
    const update = (links: Record<string, Project>, chosenKeys: string[], offeredKeys: string[]) => {
      for (const key of offeredKeys) if (links[key]?.id === project.id) delete links[key];
      for (const key of chosenKeys) links[key] = project;
    };
    update(saved.conversations, chosen.conversations, offered.conversations);
    update(saved.folders, chosen.folders.map(folderKey), offered.folders.map(folderKey));
    this.local.write(this.name, saved);
  }

  connect(project: Project, conversation: Conversation): void {
    const chosen = conversation.id ? { conversations: [conversation.id], folders: [] } : { conversations: [], folders: [conversation.folder] };
    this.choose(project, chosen, { conversations: [], folders: [] });
  }

  private saved(): Saved {
    return this.local.read<Saved>(this.name) ?? { conversations: {}, folders: {} };
  }
}
