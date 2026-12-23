/** A problem the user can understand and act on. */
export class UserError extends Error {}

/** A refusal by the chat service, with its own name for the reason. */
export class ChatError extends UserError {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
