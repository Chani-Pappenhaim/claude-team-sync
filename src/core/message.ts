import { z } from 'zod';

export const EVERYONE = 'all';
export const MAX_TEXT = 4000;

export const messageKinds = ['message', 'question', 'answer', 'status', 'task', 'notice'] as const;
export type MessageKind = (typeof messageKinds)[number];

/** What the plugin records on a message beside its visible text. */
export const detailsSchema = z.object({
  v: z.literal(1),
  kind: z.enum(messageKinds),
  project: z.string(),
  replyTo: z.string().optional(),
  isCleared: z.boolean().optional(),
});
export type Details = z.infer<typeof detailsSchema>;

const KIND_LABELS: Record<MessageKind, string> = {
  message: '', answer: '', question: 'שאלה', status: 'סטטוס', task: 'משימה', notice: 'הודעה נעוצה',
};
const RIGHT_TO_LEFT = '\u200f';
const LABEL = /^\*\u200f\[[^\]\n]*\]\* /;

/** Normalizes text so that it carries no control characters. */
export function cleanText(text: string): string {
  return text
    .replaceAll('\r\n', '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')
    .trim();
}

/** Adds a heading for people reading in the chat app. Private messages also name their project. */
export function addLabel(text: string, kind: MessageKind, privateProject: string | null): string {
  const parts = [privateProject?.replace(/[\][*\n]/g, ''), KIND_LABELS[kind]].filter(Boolean);
  return parts.length > 0 ? `*${RIGHT_TO_LEFT}[${parts.join(' · ')}]* ${text}` : text;
}

export const removeLabel = (text: string) => text.replace(LABEL, '');
export const isForEveryone = (to: string[]) => to.includes(EVERYONE);
