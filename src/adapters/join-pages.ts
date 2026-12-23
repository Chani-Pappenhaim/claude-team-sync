/** What the person finds once she is connected. */
export interface Welcome {
  name: string;
  workspaceName: string;
  /** Null when Claude was not opened in a shared project. */
  projectName: string | null;
  isInChannel: boolean;
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
  :root { color-scheme: light dark; --page: #f4f5f7; --card: #fff; --text: #1d2129; --soft: #5b6472; --line: #dfe3e8; --main: #1f5fbf; --on-main: #fff; }
  @media (prefers-color-scheme: dark) { :root { --page: #15181d; --card: #1f242b; --text: #eef1f5; --soft: #a9b3c0; --line: #343b45; --main: #8ab6ff; --on-main: #10213d; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--page); color: var(--text); font: 17px/1.6 "Segoe UI", Arial, sans-serif; }
  main { width: 100%; max-width: 480px; background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 32px; }
  h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.3; }
  p { margin: 0 0 16px; }
  ul { margin: 0 0 24px; padding-inline-start: 22px; }
  li { margin-bottom: 8px; }
  .soft { color: var(--soft); font-size: 15px; margin: 16px 0 0; }
  .button { display: block; padding: 13px 20px; border-radius: 10px; background: var(--main); color: var(--on-main); font-weight: 600; text-align: center; text-decoration: none; }
  .button:hover { filter: brightness(1.08); }
  .button:focus-visible { outline: 3px solid var(--text); outline-offset: 3px; }
  .say { display: block; padding: 12px 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--page); }`;

const page = (title: string, content: string, heading = title) => `<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${STYLE}</style></head>
<body><main><h1>${heading}</h1>${content}</main></body>
</html>`;

export const joinPage = (address: string) => page('הצטרפות לצוות', `
  <p>בלחיצה אחת קלוד יוכל לשלוח ולקבל בשבילך הודעות מהצוות.</p>
  <ul>
    <li>ייפתח דף של Slack. אם צריך, מתחברים שם.</li>
    <li>לוחצים <bdi>Allow</bdi>, וזהו.</li>
  </ul>
  <a class="button" href="${escape(address)}">התחברות ל-Slack</a>
  <p class="soft">ההודעות נשלחות בשמך. שיחות אישיות ב-Slack לא נשמרות ולא מוצגות לקלוד. אפשר להתנתק בכל רגע: "תנתק אותי מהצוות".</p>`);

export function welcomePage({ name, workspaceName, projectName, isInChannel }: Welcome): string {
  const project = projectName && `<bdi>${escape(projectName)}</bdi>`;
  const next = !project
    ? '<p>כדי לדבר עם הצוות, פותחים את קלוד קוד בתיקייה של הפרויקט המשותף.</p>'
    : isInChannel
      ? `<p>את כבר בצוות של ${project}. אפשר לחזור לקלוד ולכתוב למשל:</p><p class="say">מי עובדת על מה?</p>`
      : `<p>נשאר צעד אחד: ראש הצוות של ${project} צריכה לצרף אותך. אפשר לבקש ממנה לכתוב לקלוד שלה:</p><p class="say">תוסיפי לצוות את <bdi>${escape(name)}</bdi></p><p class="soft">ראש הצוות בפרויקט הזה היא את? כתבי לקלוד: "תפתח ערוץ לצוות".</p>`;
  const content = `<p>התחברת לסביבת העבודה <bdi>${escape(workspaceName)}</bdi>.</p>${next}<p class="soft">אפשר לסגור את החלון.</p>`;
  return page('ברוכה הבאה', content, `ברוכה הבאה, <bdi>${escape(name)}</bdi>`);
}

export const problemPage = (isDeclined: boolean) => page(isDeclined ? 'החיבור לא אושר' : 'החיבור לא הושלם', `
  <p>${isDeclined ? 'לא נשמר שום דבר.' : 'קלוד יסביר מה קרה.'} כדי לנסות שוב, חוזרים לקלוד וכותבים:</p>
  <p class="say">תחברי אותי לצוות</p>`);
