const LONGEST = 300;
/** Phrases that approve although one of their words usually holds back. */
const HARMLESS = /אין (?:לי )?(?:שום )?(?:בעיה|הערות)|(?:בלי|ללא) (?:שום )?(?:שינוי|שינויים|הערות)|(?:ואחרי|אחרי|ואחר|אחר) (?:זה|כך) (?=ת)|no problem|no changes|no objections?/gi;
/** Words that refuse, delay, limit or change something. */
const HOLDING = [
  // Refusing.
  /^[ושה]?(?:לא+|אל|אין|אינ(?:ני|י|נו)|אסור|סטופ|מיותר|ביטול|לבטל|לעצור|סתם|עדיין|טרם)$/,
  /^ו?(?:ת?עזב|ת?שכח|ת?דלג|מבטל|ת?בטל|מסרב|מתנגד|התחרט|ת?פסיק|הפסיק|ת?עצור|ת?עצר)[יוהת]*$/,
  // Delaying or limiting.
  /^ו?(?:רגע|שניה|שנייה|דקה|ת?חכ[יהו]|לחכות|ת?מתינ[יו]|ת?מתין|המתינ[יו]|המתן|להמתין|אחר|אחרי|אח"?כ|מאוחר|בהמשך|בעוד|בערב|בבוקר|בצהריים|הערב|מחר|מחרתיים|בשעה|ביום|בשבוע|קודם|לפני|עד)$/,
  /^ו?(?:אבל|רק|אולי|אם|גם|בלי|ללא|במקום|חוץ|למעט|בתנאי|ברגע|בשינוי|כש.+)$/,
  // Changing.
  /^ו?(?:ש?ת|ל)?(?:שנ[יהו]|שנות|תקנ?י?|תקן|חליפי?|חליף|החליף|וסיפי?|וסיף|הוסיף|הוסיפי|ורידי?|וריד|הוריד|הורידי|מחקי?|מחוק|כתבי?|כתוב|ערכי?|ערוך|נסחי?|נסח|קצרי?|קצר|אריכי|שימי?|שים|נסי|נסה)$/,
  /^[ובה]?(?:יותר|פחות|שוב|טעות|טעויות|שגיאה|שגיאת|שגיאות|תיקון|תיקונים|שינוי|שינויים|אבדוק|לבדוק)$/,
  // Asking.
  /^ו?(?:מה|מי|למה|מתי|איך|איפה|האם|כמה|איזה|איזו)$/,
  /^(?:no|not|nope|nah|nvm|dont|never|cannot|cant|wont|.+n't|skip|forget|abort|reject|discard|decline|stop|cancel|hang|hold|wait|later|tomorrow|tonight|first|until|before|after|when|unless|if|but|only|except|without|instead|also|maybe)$/,
  /^(?:change|fix|edit|add|remove|replace|rewrite|reword|shorten|shorter|longer|drop|delete|typo|wrong|again|what|why|who|how|where|which)$/,
];
/** "Send thanks" asks for another text. */
const SENDING_THANKS = /(?:לשלוח|ת?שלחי?|send)\s+(?:תודה|thanks)/i;
/** Commands, and messages that programs write for Claude. */
const NOT_TYPED = /^\s*\/|[<>[\]{}]|📬|claude session|sent a message|^\s*(?:task|background|agent|command|workflow)\b|\b(?:completed|finished)\b/iu;

/**
 * Whether a message that the user wrote after seeing a draft can be an approval, in whatever words.
 * This stops the usual ways to refuse, delay, ask or change. Claude, who understands the rest, decides whether it is one.
 */
export function mayApprove(message: string): boolean {
  if (!/\p{L}|👍|👌|✅|🙏|💯/u.test(message) || message.length > LONGEST || /[?؟]/.test(message) || NOT_TYPED.test(message) || SENDING_THANKS.test(message)) return false;
  const words = message.toLowerCase().replaceAll('’', "'").replaceAll('״', '"').replace(HARMLESS, ' ').split(/[^\p{L}\p{N}'"]+/u).filter(Boolean);
  return !words.some((word) => HOLDING.some((pattern) => pattern.test(word)));
}
