// Import and export (Step 11). Loaded on first use by the document commands (hard rule 5).
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { documentHtml, fileBase, htmlToImport } from "./html";
import { documentPng } from "./image";
import { toMarkdown } from "./markdown";

export { toMarkdown } from "./markdown";
export { documentHtml, renderedBodyHtml } from "./html";

/** Save a file through the browser's download. */
export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Import replaces the document in one undoable step of its own: the history group is closed
 * before and after, so neither an edit just before nor typing just after merges into it
 * (prosemirror-history otherwise groups changes made within 500 ms).
 */
function replaceDocument(editor: Editor, html: string): boolean {
  const ok = editor
    .chain()
    .focus()
    .command(({ tr }) => {
      closeHistory(tr);
      return true;
    })
    .setContent(html, { emitUpdate: true })
    .run();
  if (ok) editor.view.dispatch(closeHistory(editor.state.tr));
  return ok;
}

export function importHtml(editor: Editor, content: string): boolean {
  return replaceDocument(editor, htmlToImport(content));
}

export async function importMarkdown(editor: Editor, content: string): Promise<boolean> {
  const { markdownToHtml } = await import("./markdownParse");
  return replaceDocument(editor, markdownToHtml(content));
}

export async function exportHtml(editor: Editor): Promise<boolean> {
  download(
    `${fileBase(editor)}.html`,
    new Blob([await documentHtml(editor)], { type: "text/html" }),
  );
  return true;
}

export function exportMarkdown(editor: Editor): boolean {
  const md = toMarkdown(editor.state.doc, editor.schema);
  download(`${fileBase(editor)}.md`, new Blob([md], { type: "text/markdown" }));
  return true;
}

/** PDF through the browser's print dialog ("Save as PDF"), from a clean copy of the document. */
export async function exportPdf(editor: Editor): Promise<boolean> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0";
  frame.srcdoc = await documentHtml(editor);
  const loaded = new Promise((r) => frame.addEventListener("load", r, { once: true }));
  document.body.append(frame);
  await loaded;
  const w = frame.contentWindow;
  if (!w) return false;
  await w.document.fonts?.ready;
  await Promise.all(
    Array.from(w.document.images).map((img) =>
      img.complete ? null : img.decode().catch(() => null),
    ),
  );
  w.addEventListener("afterprint", () => frame.remove(), { once: true });
  setTimeout(() => frame.isConnected && frame.remove(), 60_000);
  w.focus();
  w.print();
  return true;
}

export async function exportImage(editor: Editor): Promise<boolean> {
  download(`${fileBase(editor)}.png`, await documentPng(editor));
  return true;
}
