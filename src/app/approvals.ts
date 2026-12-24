import { createHash } from 'node:crypto';
import { UserError } from '../core/errors.ts';
import { describeSize } from '../core/attachment.ts';
import { cleanText, EVERYONE, type MessageKind } from '../core/message.ts';
import type { Messenger } from './messenger.ts';
import type { Attachment, LocalStore, Project } from './ports.ts';
import type { Roster } from './roster.ts';

const VALID_MS = 24 * 60 * 60_000;

/** Something Claude wants to send. */
export interface Draft {
  kind: MessageKind;
  text: string;
  /** Names as Claude wrote them. Unused for an answer. */
  to: string[];
  /** The answered message. */
  replyTo?: string;
  files?: Attachment[];
  /** The name for a private channel, if a new one has to be opened. */
  channelName?: string | null;
}

interface Shown {
  to: string[];
  at: number;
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
    const { local, project, roster, messenger } = this.parts;
    const to = draft.replyTo ? await messenger.audienceOf(draft.replyTo) : await messenger.recipients(draft.to);
    const nameOf = (id: string) => roster.known().find((m) => m.id === id)?.name ?? id;
    const isPublic = to.includes(EVERYONE);
    const audience = isPublic ? `כל הצוות: ${roster.known().map((m) => m.name).join(', ')}` : `${to.map(nameOf).join(', ')} (ערוץ פרטי, רק לכן)`;
    local.write(this.nameOf(draft), { to, at: Date.now() } satisfies Shown);
    local.prune('approvals');
    // The text comes last, so that nothing in it can pass for the lines above.
    const newChannel = !isPublic && draft.channelName ? [`שם הערוץ, אם ייפתח חדש: ${draft.channelName}`] : [];
    return [`לשלוח ל-Slack? פרויקט ${project.name}`, `אל: ${audience}`, ...newChannel, draft.files ? `קבצים: ${draft.files.map((f) => `${f.name} (${describeSize(f.bytes.length)}, מתוך ${f.folder})`).join(' · ')}` : `סוג: ${KINDS[draft.kind]}`, `נוסח: ${cleanText(draft.text) || (draft.files ? '(בלי טקסט)' : '(מחיקת הסטטוס)')}`].join('\n');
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

  private nameOf({ kind, text, to, replyTo, files, channelName }: Draft): string {
    const content = JSON.stringify([this.parts.project.id, kind, text, to, replyTo ?? null, ...(files ?? []).map((f) => [f.folder, f.name, f.fingerprint]), ...(channelName ? [{ channelName }] : [])]);
    return `approvals/${createHash('sha256').update(content).digest('hex')}`;
  }
}
