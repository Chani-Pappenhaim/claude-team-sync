import path from 'node:path';
import type { LocalStore, PlacedProject } from './ports.ts';

/** One conversation in Claude Code. The id is null when Claude Code did not tell it. */
export interface Conversation {
  id: string | null;
  folder: string;
}

interface Saved {
  conversations: Record<string, PlacedProject>;
  folders: Record<string, PlacedProject>;
  /** Projects of Claude itself, by their id. */
  claudeProjects: Record<string, PlacedProject>;
}

/** What a person connects to a shared project. */
export interface Choice {
  conversations: string[];
  folders: string[];
  claudeProjects: string[];
}

export const NOTHING: Choice = { conversations: [], folders: [], claudeProjects: [] };

const RECORD = 'connected';
/** Where earlier versions kept the choices, separately for every workspace. */
const EARLIER = 'links';

const WORKTREE = /[\\/]\.claude[\\/]worktrees[\\/][^\\/]+$/;

/** Gives every spelling of a folder one form. A work copy that Claude made counts as its original folder. */
export function folderKey(folder: string): string {
  const full = path.resolve(folder).replace(WORKTREE, '');
  return process.platform === 'win32' ? full.toLowerCase() : full;
}

/** Remembers, on this computer only, which conversations belong to which shared project. */
export class ConversationLinks {
  private readonly local: LocalStore;
  private readonly claudeProjectOf: (conversation: string) => string | null;

  constructor(local: LocalStore, claudeProjectOf: (conversation: string) => string | null = () => null) {
    this.local = local;
    this.claudeProjectOf = claudeProjectOf;
  }

  /** The most specific choice wins: the conversation itself, then its Claude project, then its folder. */
  projectOf({ id, folder }: Conversation): PlacedProject | null {
    const { conversations, folders, claudeProjects } = this.saved();
    if (id && conversations[id]) return conversations[id];
    const claudeProject = id && Object.keys(claudeProjects).length > 0 ? this.claudeProjectOf(id) : null;
    return (claudeProject && claudeProjects[claudeProject]) || folders[folderKey(folder)] || null;
  }

  /** The project chosen for a whole folder, with its future conversations. */
  projectOfFolder(folder: string): PlacedProject | null {
    return this.saved().folders[folderKey(folder)] ?? null;
  }

  projectOfClaudeProject(id: string): PlacedProject | null {
    return this.saved().claudeProjects[id] ?? null;
  }

  projectOfConversation(id: string): PlacedProject | null {
    return this.saved().conversations[id] ?? null;
  }

  chosenFor({ id }: { id: string }): Choice {
    const of = (links: Record<string, PlacedProject>) => Object.keys(links).filter((key) => links[key]!.id === id);
    const { conversations, folders, claudeProjects } = this.saved();
    return { conversations: of(conversations), folders: of(folders), claudeProjects: of(claudeProjects) };
  }

  /** Makes the chosen ones belong to the project, and disconnects those that were offered and not chosen. */
  choose(project: PlacedProject, chosen: Choice, offered: Choice): void {
    const saved = this.saved();
    const update = (links: Record<string, PlacedProject>, chosenKeys: string[], offeredKeys: string[]) => {
      for (const key of offeredKeys) if (links[key]?.id === project.id) delete links[key];
      for (const key of chosenKeys) links[key] = project;
    };
    update(saved.conversations, chosen.conversations, offered.conversations);
    update(saved.folders, chosen.folders.map(folderKey), offered.folders.map(folderKey));
    update(saved.claudeProjects, chosen.claudeProjects, offered.claudeProjects);
    this.local.write(RECORD, saved);
    for (const name of this.local.names(EARLIER)) this.local.remove(name);
  }

  connect(project: PlacedProject, conversation: Conversation): void {
    this.choose(project, { ...NOTHING, ...(conversation.id ? { conversations: [conversation.id] } : { folders: [conversation.folder] }) }, NOTHING);
  }

  private saved(): Saved {
    const none: Saved = { conversations: {}, folders: {}, claudeProjects: {} };
    const saved = this.local.read<Saved>(RECORD);
    if (saved) return saved;
    for (const name of this.local.names(EARLIER)) {
      const workspace = name.slice(EARLIER.length + 1);
      const earlier = this.local.read<Partial<Record<keyof Saved, Record<string, { id: string; name: string }>>>>(name) ?? {};
      for (const kind of ['conversations', 'folders', 'claudeProjects'] as const) {
        for (const [key, project] of Object.entries(earlier[kind] ?? {})) none[kind][key] = { ...project, workspace };
      }
    }
    return none;
  }
}
