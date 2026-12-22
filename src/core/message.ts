import { z } from 'zod';

export const EVERYONE = 'all';
export const MAX_TEXT = 4000;

const box = z.object({ from: z.string(), keys: z.record(z.string(), z.string()), data: z.string() });

export const messageKinds = ['message', 'question', 'answer', 'status', 'task', 'notice'] as const;
export type MessageKind = (typeof messageKinds)[number];

const envelopeSchema = z.object({
  v: z.literal(1),
  type: z.literal('message'),
  kind: z.enum(messageKinds),
  project: z.string(),
  to: z.array(z.string()).min(1),
  replyTo: z.number().int().optional(),
  sentAt: z.string(),
  box: box.optional(),
  signature: z.string(),
});

const registrationSchema = z.object({
  v: z.literal(1),
  type: z.literal('member'),
  name: z.string().min(1).max(60),
  encryptionKey: z.string(),
  signingKey: z.string(),
});

export type SealedBox = z.infer<typeof box>;
export type Envelope = z.infer<typeof envelopeSchema>;
export type Registration = z.infer<typeof registrationSchema>;

/** One entry as it is kept in the shared store. */
export interface StoredEntry {
  id: number;
  author: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

const PREFIX = '<!-- team-sync ';
const SUFFIX = ' -->';

/** Writes structured details in a hidden header, followed by text for people browsing the store. */
export function encodeBody(details: Envelope | Registration, text: string): string {
  const json = JSON.stringify(details).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('--', '-\\u002d');
  return `${PREFIX}${json}${SUFFIX}\n\n${text}`;
}

function decode<T>(schema: z.ZodType<T>, body: string): { details: T; text: string } | null {
  const end = body.indexOf(SUFFIX);
  if (!body.startsWith(PREFIX) || end < 0) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(body.slice(PREFIX.length, end)));
    return parsed.success ? { details: parsed.data, text: cleanText(body.slice(end + SUFFIX.length)) } : null;
  } catch {
    return null;
  }
}

export const decodeEnvelope = (body: string) => decode(envelopeSchema, body);
export const decodeRegistration = (body: string) => decode(registrationSchema, body);

/** Normalizes text so that it survives storage unchanged and carries no control characters. */
export function cleanText(text: string): string {
  return text
    .replaceAll('\r\n', '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')
    .trim();
}

/** The part of a message that its signature protects. */
export function signedContent(author: string, envelope: Omit<Envelope, 'signature'>, text: string): string {
  const content = envelope.box ? [envelope.box.from, envelope.box.data, Object.entries(envelope.box.keys).sort()] : text;
  return JSON.stringify([envelope.v, envelope.kind, envelope.project, author, envelope.to, envelope.replyTo ?? null, envelope.sentAt, content]);
}

/** Ties encrypted text to its author, project and recipients. */
export function encryptionContext(author: string, project: string, to: string[]): string {
  return JSON.stringify(['v1', project, author, to]);
}

export const isForEveryone = (to: string[]) => to.includes(EVERYONE);
export const isAddressedTo = (to: string[], login: string) => isForEveryone(to) || to.includes(login);
