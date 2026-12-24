import { z } from 'zod';
import { readAttachment } from '../adapters/attachments.ts';
import type { Draft } from '../app/approvals.ts';
import { MAX_FILES } from '../core/attachment.ts';
import { EVERYONE } from '../core/message.ts';

const text = z.string().describe('The text, in the language the user writes in');
const recipients = z.array(z.string()).min(1).describe('Names or Slack usernames, or ["all"] for the whole team. Named people receive it in a separate private channel for just them.');

const sending = <T extends z.ZodObject>(inputSchema: T, draft: (input: z.output<T>) => Draft) => ({ inputSchema, draft: (input: unknown) => draft(inputSchema.parse(input)) });

/** Every tool that sends something to teammates, and what it would send. */
export const sendingTools = {
  send_message: sending(z.object({ to: recipients, text, kind: z.enum(['message', 'question']).default('message') }), (input) => input),
  send_file: sending(
    z.object({ to: recipients, paths: z.array(z.string()).min(1).max(MAX_FILES).describe('Full paths of files on this computer'), text: text.default('') }),
    ({ to, paths, text }) => ({ kind: 'message', text, to, files: paths.map(readAttachment) }),
  ),
  reply: sending(z.object({ id: z.string().describe('The id of the message'), text }), ({ id, text }) => ({ kind: 'answer', text, to: [], replyTo: id })),
  set_status: sending(z.object({ text }), ({ text }) => ({ kind: 'status', text, to: [EVERYONE] })),
  assign_task: sending(z.object({ to: recipients, text }), ({ to, text }) => ({ kind: 'task', text, to })),
  pin_notice: sending(z.object({ text }), ({ text }) => ({ kind: 'notice', text, to: [EVERYONE] })),
};
export type SendingTool = keyof typeof sendingTools;
