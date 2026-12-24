const APPROVING = [
  'מאשרת', 'מאשר', 'מאושר', 'מאושרת', 'מסכימה', 'מסכים', 'כן', 'בסדר', 'אוקיי', 'אוקי', 'סבבה', 'לשלוח', 'שלחי', 'שלח', 'תשלחי', 'תשלח',
  'yes', 'ok', 'okay', 'approve', 'approved', 'agreed', 'send',
];
const NEUTRAL = ['אני', 'את', 'זה', 'אותו', 'אותה', 'ההודעה', 'הקובץ', 'עכשיו', 'בבקשה', 'תודה', 'מצוין', 'יופי', 'מעולה', 'i', 'it', 'the', 'message', 'now', 'please', 'thanks'];

/** "Send thanks" asks for another text. */
const SENDING_THANKS = /(?:לשלוח|ת?שלחי?|send)\s+(?:תודה|thanks)/i;

/**
 * Whether a whole message says nothing but "I approve".
 * A condition, a question, a correction or any unknown word means that it does not.
 */
export function isApproval(message: string): boolean {
  if (message.length > 60 || /[?؟]/.test(message) || SENDING_THANKS.test(message)) return false;
  const words = message.toLowerCase().split(/[\s,.!:;\-–—\p{Extended_Pictographic}\p{Cf}\ufe0f]+/u).filter(Boolean);
  return words.some((w) => APPROVING.includes(w)) && words.every((w) => APPROVING.includes(w) || NEUTRAL.includes(w));
}
