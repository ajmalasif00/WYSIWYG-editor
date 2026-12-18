import type { Editor } from "@tiptap/core";
import { executeCommand, getCommand, type AnyCommand } from "@/registry";
import { armBlockMotion } from "@/editor/extensions/blockMotion";
import type { ComposeCtx } from "./context";

/**
 * Blocks created by a surface command fade and rise in (DESIGN.md catalogue). Inline inserts,
 * edits to an existing node and typing never animate.
 */
export function armInsertMotion(editor: Editor, c: AnyCommand) {
  if ((c.insertGroup && c.insertGroup !== "Inline") || c.id === "duplicateBlock") {
    armBlockMotion(editor.view);
  }
}

/** Viewport rect of the caret (or selection start). */
export function caretRect(editor: Editor): DOMRect {
  const { from, to } = editor.state.selection;
  try {
    const a = editor.view.coordsAtPos(from);
    const b = editor.view.coordsAtPos(to);
    return new DOMRect(
      Math.min(a.left, b.left),
      Math.min(a.top, b.top),
      Math.abs(b.right - a.left),
      Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top),
    );
  } catch {
    return editor.view.dom.getBoundingClientRect();
  }
}

const anchorRect = (anchor?: Element | DOMRect | null, editor?: Editor) =>
  anchor instanceof DOMRect ? anchor : anchor ? anchor.getBoundingClientRect() : caretRect(editor!);

const IMPORT_ACCEPT: Record<string, string> = {
  importHtml: ".html,.htm,text/html",
  importMarkdown: ".md,.markdown,.txt,text/markdown,text/plain",
};

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}

/**
 * Run a registry command from a surface. Commands that need input (a URL, a file, an emoji)
 * open the matching input UI anchored to `anchor` instead, which calls back with arguments.
 */
export async function runFromSurface(
  ctx: ComposeCtx,
  cmd: AnyCommand | string,
  opts: { args?: unknown; anchor?: Element | DOMRect | null } = {},
): Promise<boolean> {
  const c = typeof cmd === "string" ? getCommand(cmd) : cmd;
  const { editor } = ctx;
  if (opts.args === undefined && c.input) {
    if (c.input === "import") {
      const file = await pickFile(IMPORT_ACCEPT[c.id] ?? "");
      if (!file) return false;
      const res = await executeCommand(editor, c.id, { content: await file.text() });
      ctx.announce(res.ok ? `Imported ${file.name}` : res.error);
      return res.ok;
    }
    ctx.ui.set({
      input: { kind: c.input, commandId: c.id, anchor: anchorRect(opts.anchor, editor) },
    });
    return true;
  }
  try {
    armInsertMotion(editor, c);
    const res = await executeCommand(editor, c.id, opts.args);
    if (!res.ok) ctx.announce(res.error);
    return res.ok;
  } catch (e) {
    ctx.announce(e instanceof Error ? e.message : String(e));
    return false;
  }
}

/**
 * Keyboard activation (click with detail 0) keeps focus on the toolbar button, so keyboard
 * users can keep working in the toolbar. Pointer activation returns focus to the text.
 */
export function keepKeyboardFocus(
  e: { detail: number; currentTarget: HTMLElement },
  start: () => Promise<unknown>,
) {
  if (e.detail !== 0) return void start();
  const btn = e.currentTarget;
  const root = btn.closest(".cx-root");
  const doc = root?.querySelector<HTMLElement>(".ProseMirror");
  if (!doc) return void start();
  // Armed before the command starts: WebKit focuses the document synchronously inside it.
  // Commands call Tiptap's focus(), which lands a frame later. While the command settles, any focus
  // the document takes goes straight back to whatever chrome element lost it (usually this button,
  // or a sibling the user has already arrowed to).
  const bounce = (ev: FocusEvent) => {
    const from = ev.relatedTarget instanceof HTMLElement ? ev.relatedTarget : null;
    const back =
      from && from.isConnected && root!.contains(from) && !doc.contains(from) ? from : btn;
    if (back.isConnected) back.focus({ preventScroll: true });
  };
  doc.addEventListener("focus", bounce);
  const stop = () => doc.removeEventListener("focus", bounce);
  void start().finally(() => requestAnimationFrame(() => requestAnimationFrame(stop)));
}
