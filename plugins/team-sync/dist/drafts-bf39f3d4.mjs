import { _enum, array, chosenChannelName, object, readAttachment, string } from "./compose-736a78d0.mjs";
// src/entry/drafts.ts
const text = string().describe("The text, in the language the user writes in");
const recipients = array(string()).min(1).describe("Names or Slack usernames, or [\"all\"] for the whole team. Named people receive it in a separate private channel for just them.");
const channel_name = string().optional().describe("A name for the private channel, used only when a new one is opened for these people. Only when the user asks for a certain name.");
const sending = (inputSchema, draft) => ({
	inputSchema,
	draft: (input) => draft(inputSchema.parse(input))
});
/** Every tool that sends something to teammates, and what it would send. */
const sendingTools = {
	send_message: sending(object({
		to: recipients,
		text,
		kind: _enum(["message", "question"]).default("message"),
		channel_name
	}), ({ channel_name, ...input }) => ({
		...input,
		channelName: chosenChannelName(channel_name)
	})),
	send_file: sending(object({
		to: recipients,
		paths: array(string()).min(1).max(5).describe("Full paths of files on this computer"),
		text: text.default(""),
		channel_name
	}), ({ to, paths, text, channel_name }) => ({
		kind: "message",
		text,
		to,
		files: paths.map(readAttachment),
		channelName: chosenChannelName(channel_name)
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
	edit_message: sending(object({
		id: string().describe("The id of the user's own message"),
		text
	}), ({ id, text }) => ({
		kind: "message",
		text,
		to: [],
		edits: id
	})),
	set_status: sending(object({ text }), ({ text }) => ({
		kind: "status",
		text,
		to: ["all"]
	})),
	assign_task: sending(object({
		to: recipients,
		text,
		channel_name
	}), ({ to, text, channel_name }) => ({
		kind: "task",
		text,
		to,
		channelName: chosenChannelName(channel_name)
	})),
	pin_notice: sending(object({ text }), ({ text }) => ({
		kind: "notice",
		text,
		to: ["all"]
	}))
};
export { sendingTools };
