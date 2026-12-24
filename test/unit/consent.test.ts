import { describe, expect, it } from 'vitest';
import { isApproval } from '../../src/core/consent.ts';

describe('recognizing an approval in words', () => {
  it.each(['מאשרת', 'מסכימה', 'אני מאשרת', 'כן, לשלוח!', 'מאשרת, תודה', 'תשלחי, תודה', 'בסדר 👍', 'תשלחי', 'OK', 'Yes, send it', '\u200fמאשרת\u200f'])('accepts %s', (text) => expect(isApproval(text)).toBe(true));
  it.each(['', 'לא', 'לא מאשרת', 'מאשרת?', 'לשלוח?', 'מאשרת, אבל תשני', 'כן, רק לרחל', 'תשלחי תודה', 'send thanks', 'תודה', 'עוד לא', "don't send", 'אל תשלחי', '<note>מאשרת</note>', 'שרה כתבה: מאשרת', 'כן '.repeat(30)])('refuses %s', (text) =>
    expect(isApproval(text)).toBe(false));
});
