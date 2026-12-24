import { createHash } from 'node:crypto';

/** What the person finds once she is connected. */
export interface Welcome {
  name: string;
  workspaceName: string;
  /** Null when the conversation is not connected to a shared project. */
  projectName: string | null;
  isInChannel: boolean;
}

export const escape = (text: string) =>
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
  button.button { width: 100%; border: 0; font: inherit; font-weight: 600; cursor: pointer; }
  .quiet { padding: 8px 14px; border: 1px solid var(--line); border-radius: 8px; background: transparent; color: var(--text); font: inherit; font-size: 15px; cursor: pointer; text-decoration: none; display: inline-block; }
  .quiet:hover { border-color: var(--text); }
  .quiet:focus-visible, summary:focus-visible, input:focus-visible { outline: 3px solid var(--main); outline-offset: 2px; }
  h2 { margin: 24px 0 8px; font-size: 18px; }
  .rows { list-style: none; margin: 0 0 16px; padding: 0; }
  .rows > li { margin: 0; padding: 14px 0; border-top: 1px solid var(--line); }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .actions + .button { margin-top: 16px; }
  .people .row { flex-wrap: nowrap; min-height: 52px; border-top: 1px solid var(--line); }
  .people .row label { flex: 1; overflow-wrap: anywhere; }
  .people { max-height: 300px; overflow: auto; margin: 0 0 16px; padding: 0; border: 0; }
  .people legend { padding: 0; margin-bottom: 8px; }
  .unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .people label { display: flex; gap: 10px; align-items: center; padding: 9px 4px; cursor: pointer; }
  .people input { width: 18px; height: 18px; accent-color: var(--main); }
  .people .all { border-bottom: 1px solid var(--line); }
  .people small { color: var(--soft); }
  .field { display: block; margin: 0 0 12px; }
  .field input { display: block; width: 100%; margin-top: 4px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: transparent; color: var(--text); font: inherit; }
  .group { border-top: 1px solid var(--line); padding: 10px 0; margin: 0; }
  .group > summary { overflow-wrap: anywhere; }
  .note { padding: 12px 16px; border: 1px solid var(--main); border-radius: 10px; margin: 0 0 16px; }
  form { margin: 0; }
  summary { cursor: pointer; }
  details { margin-top: 8px; }
  a { color: var(--main); }
  html:has(.tabs) { scrollbar-gutter: stable; }
  body:has(.tabs) { place-items: start center; }
  main:has(.tabs) { max-width: 860px; display: flex; flex-direction: column; }
  .top { order: -2; min-height: 48px; display: flex; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 20px; color: var(--soft); font-size: 15px; }
  .leave { position: relative; margin: 0; flex: none; }
  .leave summary { list-style: none; }
  .leave summary::-webkit-details-marker, .project summary::-webkit-details-marker { display: none; }
  .leave > div { position: absolute; z-index: 1; top: calc(100% + 6px); inset-inline-end: 0; width: 260px; padding: 16px; background: var(--card); color: var(--text); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
  .tabs { order: -1; display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 24px; border-bottom: 1px solid var(--line); }
  .tabs a { padding: 10px 16px; margin-bottom: -1px; border-bottom: 3px solid transparent; color: var(--soft); text-decoration: none; }
  .tabs a:hover { color: var(--text); }
  .tabs a[aria-current] { border-color: var(--main); color: var(--text); font-weight: 600; }
  .tabs a:focus-visible { outline: 3px solid var(--main); outline-offset: -3px; }
  .steps { margin: 0 0 16px; padding-inline-start: 22px; }
  .steps li { margin-bottom: 16px; }
  .steps .quiet { margin-top: 8px; }
  .home { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 28px; margin-top: 12px; }
  .home aside { position: sticky; top: 24px; align-self: start; padding: 20px; background: var(--page); border: 1px solid var(--line); border-radius: 12px; }
  .home aside h2 { margin: 0 0 12px; }
  .projects { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
  .projects > li { margin: 0; }
  .project { margin: 0; border: 1px solid var(--line); border-radius: 12px; }
  .project[open], .project:hover { border-color: var(--main); }
  .project summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; padding: 16px 18px; border-radius: 12px; list-style: none; overflow-wrap: anywhere; }
  .project summary strong { font-size: 18px; }
  .project summary small { grid-row: 2; color: var(--soft); font-size: 15px; }
  .project summary::after { content: ""; grid-area: 1 / 2 / 3 / 3; width: 9px; height: 9px; margin-inline: 12px 4px; border: solid var(--soft); border-width: 0 2px 2px 0; transform: rotate(45deg); }
  .project[open] summary::after { transform: rotate(225deg); }
  .project .actions { margin: 0; padding: 0 18px 18px; }
  @media (max-width: 720px) { .home { grid-template-columns: minmax(0, 1fr); } .home aside { position: static; } }
  .say { display: block; padding: 12px 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--page); }`;

const COPY = `const link = document.getElementById('link');
document.getElementById('copy').addEventListener('click', async () => {
  link.select();
  const isCopied = await navigator.clipboard.writeText(link.value).then(() => true, () => false);
  document.getElementById('copied').textContent = isCopied ? 'הקישור הועתק.' : 'הקישור מסומן. להעתקה לוחצים Ctrl+C.';
});`;
/** The only script in the window. The fingerprint lets browsers run it and nothing else. */
export const COPY_SCRIPT = `<script>${COPY}</script>`;
export const COPY_FINGERPRINT = `sha256-${createHash('sha256').update(COPY).digest('base64')}`;

export const page = (title: string, content: string, heading = title, head = '') => `<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${STYLE}</style>${head}</head>
<body><main><h1>${heading}</h1>${content}</main></body>
</html>`;

export const joinPage = (address: string) => page('הצטרפות לצוות', `
  <p>בלחיצה אחת קלוד יוכל לשלוח ולקבל בשבילך הודעות מהצוות.</p>
  <ul>
    <li>ייפתח דף של Slack. אם צריך, מתחברים שם.</li>
    <li>לוחצים <bdi>Allow</bdi>, וזהו.</li>
  </ul>
  <a class="button" href="${escape(address)}">התחברות ל-Slack</a>
  <p class="soft">ההודעות נשלחות בשמך. התוסף קורא רק ערוצים שהוא פתח, ולא את השיחות הפרטיות שלך ב-Slack. אפשר להתנתק בכל רגע: "תנתק אותי מהצוות".</p>`);

export function welcomePage({ name, workspaceName, projectName, isInChannel }: Welcome): string {
  const project = projectName && `<bdi>${escape(projectName)}</bdi>`;
  const next = !project
    ? '<p>נשאר לחבר את השיחות שלך לפרויקט של הצוות. עושים את זה בחלון "הצוות שלי", מקיצור הדרך בשולחן העבודה.</p>'
    : isInChannel
      ? `<p>את כבר בצוות של ${project}. אפשר לחזור לקלוד ולכתוב למשל:</p><p class="say">מי עובדת על מה?</p>`
      : `<p>נשאר צעד אחד: ראש הצוות של ${project} צריכה לצרף אותך. אפשר לבקש ממנה לכתוב לקלוד שלה:</p><p class="say">תוסיפי לצוות את <bdi>${escape(name)}</bdi></p>`;
  const content = `<p>התחברת לסביבת העבודה <bdi>${escape(workspaceName)}</bdi>.</p>${next}<p class="soft">אפשר לסגור את החלון.</p>`;
  return page('ברוכה הבאה', content, `ברוכה הבאה, <bdi>${escape(name)}</bdi>`);
}

export const problemPage = (isDeclined: boolean) => page(isDeclined ? 'החיבור לא אושר' : 'החיבור לא הושלם', `
  <p>${isDeclined ? 'לא נשמר שום דבר.' : 'קלוד יסביר מה קרה.'} כדי לנסות שוב, חוזרים לקלוד וכותבים:</p>
  <p class="say">תחברי אותי לצוות</p>`);
