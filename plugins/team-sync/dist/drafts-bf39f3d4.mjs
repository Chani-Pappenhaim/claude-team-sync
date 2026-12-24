import { _enum, array, object, readAttachment, string } from "./compose-4958b06d.mjs";
// src/entry/drafts.ts
const text = string().describe("The text, in the language the user writes in");
const recipients = array(string()).min(1).describe("Names or Slack usernames, or [\"all\"] for the whole team. Named people receive it in a separate private channel for just them.");
const sending = (inputSchema, draft) => ({
	inputSchema,
	draft: (input) => draft(inputSchema.parse(input))
});
/** Every tool that sends something to teammates, and what it would send. */
const sendingTools = {
	send_message: sending(object({
		to: recipients,
		text,
		kind: _enum(["message", "question"]).default("message")
	}), (input) => input),
	send_file: sending(object({
		to: recipients,
		paths: array(string()).min(1).max(5).describe("Full paths of files on this computer"),
		text: text.default("")
	}), ({ to, paths, text }) => ({
		kind: "message",
		text,
		to,
		files: paths.map(readAttachment)
	})),
	reply: sending(object({
		id: string().describe("The id of the message"),
		text
	}), ({ id, text }) => ({
		kind: "answer",
		text,
		to: [],
		replyTo: id
	})),
	set_status: sending(object({ text }), ({ text }) => ({
		kind: "status",
		text,
		to: ["all"]
	})),
	assign_task: sending(object({
		to: recipients,
		text
	}), ({ to, text }) => ({
		kind: "task",
		text,
		to
	})),
	pin_notice: sending(object({ text }), ({ text }) => ({
		kind: "notice",
		text,
		to: ["all"]
	}))
};
export { sendingTools };
