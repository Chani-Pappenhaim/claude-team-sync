import { createHash } from 'node:crypto';
import { mayApprove } from '../core/consent.ts';
import { UserError } from '../core/errors.ts';
import { describeSize } from '../core/attachment.ts';
import { cleanText, EVERYONE, type MessageKind } from '../core/message.ts';
import type { Messenger } from './messenger.ts';
import type { Attachment, LocalStore, Project } from './ports.ts';
import type { Roster } from './roster.ts';

const SHOWN_BEFORE = 120;
const VALID_MS = 24 * 60 * 60_000;
const WORDS_VALID_MS = 30 * 60_000;

/** Something Claude wants to send. */
export interface Draft {
  kind: MessageKind;
  text: string;
  /** Names as Claude wrote them. Unused for an answer. */
  to: string[];
  /** The answered message. */
  replyTo?: string;
  /** The person's own message whose text this replaces. */
  edits?: string;
  files?: Attachment[];
  /** The name for a private channel, if a new one has to be opened. */
  channelName?: string | null;
}

interface Shown {
  to: string[];
  at: number;
}

/** The last thing that one conversation showed for approval in words. */
interface Preview {
  /** The exact content, recipients and description. */
  proof: string;
  description: string;
  at: number;
  /** Whether the draft itself was displayed to the user, and not only Claude's words about it. */
  isDisplayed: boolean;
  isApproved: boolean;
}

const previewOf = (conversation: string) => `previews/${encodeURIComponent(conversation)}`;

/** Gives the draft that is about to be displayed to the user. Only a displayed draft can be approved in words. */
export function display(local: LocalStore, conversation: string): string | null {
  const preview = local.read<Preview>(previewOf(conversation));
  if (!preview) return null;
  local.write(previewOf(conversation), { ...preview, isDisplayed: true } satisfies Preview);
  return preview.description;
}

/**
 * Takes in what the user wrote. It can approve only what was shown last, and only as her very next message.
 * Returns whether it can be an approval. Claude, who understands the words, sends only if it is one.
 */
export function hearUser(local: LocalStore, conversation: string, message: string): boolean {
  const preview = local.read<Preview>(previewOf(conversation));
  if (!preview) return false;
  const isApproved = preview.isDisplayed && !preview.isApproved && Date.now() - preview.at < WORDS_VALID_MS && mayApprove(message);
  if (isApproved) local.write(previewOf(conversation), { ...preview, isApproved } satisfies Preview);
  else local.remove(previewOf(conversation));
  return isApproved;
}

const KINDS: Record<MessageKind, string> = {
  message: 'הודעה', question: 'שאלה', answer: 'תשובה', status: 'סטטוס', task: 'משימה', notice: 'הודעה נעוצה',
};

/** Makes sure that only what the user was shown, and only to the people she was shown, is sent. */
export class Approvals {
  private readonly parts: { local: LocalStore; project: Project; roster: Roster; messenger: Messenger };

  constructor(parts: Approvals['parts']) {
    this.parts = parts;
  }

  /** Describes the exact text and recipients for the user to approve, and remembers that they were shown. */
  async show(draft: Draft): Promise<string> {
    const { to, description } = await this.describe(draft);
    this.remember(draft, to);
    return description;
  }

  private remember(draft: Draft, to: string[]): void {
    const { local } = this.parts;
    local.write(this.nameOf(draft), { to, at: Date.now() } satisfies Shown);
    local.prune('approvals');
  }

  private async describe(draft: Draft): Promise<{ to: string[]; description: string }> {
    const { project, roster, messenger } = this.parts;
    const before = draft.edits ? await messenger.editable(draft.edits) : null;
    const existing = draft.replyTo ?? draft.edits;
    const to = existing ? await messenger.audienceOf(existing) : await messenger.recipients(draft.to);
    const nameOf = (id: string) => roster.known().find((m) => m.id === id)?.name ?? id;
    const isPublic = to.includes(EVERYONE);
    const audience = isPublic ? `כל הצוות: ${roster.known().map((m) => m.name).join(', ')}` : `${to.map(nameOf).join(', ')} (ערוץ פרטי, רק לכן)`;
    // The text comes last, so that nothing in it can pass for the lines above.
    const newChannel = !isPublic && draft.channelName ? [`שם הערוץ, אם ייפתח חדש: ${draft.channelName}`] : [];
    if (before !== null) {
      const start = before.replace(/\s+/g, ' ').slice(0, SHOWN_BEFORE);
      const description = [`לערוך הודעה שנשלחה ב-Slack? פרויקט ${project.name}`, `אל: ${audience}`, `היה: ${start}${before.length > SHOWN_BEFORE ? '…' : ''}`, `נוסח חדש: ${cleanText(draft.text)}`].join('\n');
      return { to, description };
    }
    const description = [`לשלוח ל-Slack? פרויקט ${project.name}`, `אל: ${audience}`, ...newChannel, draft.files ? `קבצים: ${draft.files.map((f) => `${f.name} (${describeSize(f.bytes.length)}, מתוך ${f.folder})`).join(' · ')}` : `סוג: ${KINDS[draft.kind]}`, `נוסח: ${cleanText(draft.text) || (draft.files ? '(בלי טקסט)' : '(מחיקת הסטטוס)')}`].join('\n');
    return { to, description };
  }

  /** Prepares a draft that the user can approve in words. This alone never lets anything be sent. */
  async preview(draft: Draft, conversation: string): Promise<string> {
    const { local } = this.parts;
    const { to, description } = await this.describe(draft);
    local.write(previewOf(conversation), { proof: this.proofOf(draft, to, description), description, at: Date.now(), isDisplayed: false, isApproved: false } satisfies Preview);
    local.prune('previews');
    return description;
  }

  /** Describes a draft that is about to be sent, and tells whether the user already approved exactly this in words. Each approval counts once. */
  async request(draft: Draft, conversation: string): Promise<{ description: string; isApproved: boolean }> {
    const { local } = this.parts;
    const { to, description } = await this.describe(draft);
    this.remember(draft, to);
    const isApproved = await local.exclusive(`approving-${encodeURIComponent(conversation)}`, async () => {
      const preview = local.read<Preview>(previewOf(conversation));
      local.remove(previewOf(conversation));
      return !!preview?.isApproved && Date.now() - preview.at < WORDS_VALID_MS && preview.proof === this.proofOf(draft, to, description);
    });
    return { description, isApproved };
  }

  private proofOf(draft: Draft, to: string[], description: string): string {
    return JSON.stringify([this.nameOf(draft), to, description]);
  }

  /** Returns the recipients that were shown. Refuses anything that was not shown first. */
  take(draft: Draft): string[] {
    const { local } = this.parts;
    const shown = local.read<Shown>(this.nameOf(draft));
    local.remove(this.nameOf(draft));
    if (!shown || Date.now() - shown.at > VALID_MS) {
      throw new UserError('Nothing was sent, because the user was not asked to approve exactly this content and these recipients. Ask the user to open a new conversation and try again.');
    }
    return shown.to;
  }

  private nameOf({ kind, text, to, replyTo, edits, files, channelName }: Draft): string {
    const content = JSON.stringify([this.parts.project.id, kind, text, to, replyTo ?? null, ...(files ?? []).map((f) => [f.folder, f.name, f.fingerprint]), ...(channelName ? [{ channelName }] : []), ...(edits ? [{ edits }] : [])]);
    return `approvals/${createHash('sha256').update(content).digest('hex')}`;
  }
}
