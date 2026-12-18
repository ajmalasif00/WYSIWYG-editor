import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import {
  commitAiRecording,
  pauseAiRecording,
  revertAiRecording,
  startAiRecording,
} from "@/editor/extensions/aiPreview";
import { executeCommand, getCommand } from "@/registry";
import type { AiCall } from "./types";

/** The selection when the takeover opened (the document itself is restored by inverse steps). */
export type Base = { from: number; to: number };

/**
 * One change the person accepts or rejects. Targeting calls (`selectText`) are not changes on
 * their own; they travel with the action that follows them.
 */
export type ReviewItem = {
  calls: AiCall[];
  /** Registry name of the action, as shown on every surface, plus its target. */
  label: string;
  reason?: string;
  keep: boolean;
  /** Set after a preview run. */
  ok?: boolean;
  error?: string;
};

export function captureBase(editor: Editor): Base {
  const { from, to } = editor.state.selection;
  return { from, to };
}

const nameOf = (id: string) => {
  try {
    return getCommand(id).label;
  } catch {
    return id; // unknown command: the preview reports it
  }
};

export function toItems(calls: AiCall[]): ReviewItem[] {
  const items: ReviewItem[] = [];
  let targets: AiCall[] = [];
  for (const call of calls) {
    if (call.command === "selectText") {
      targets.push(call);
      continue;
    }
    const target = targets.at(-1)?.args as { text?: string; place?: string } | undefined;
    const where = target?.text
      ? ` · “${target.text}”`
      : target?.place === "end"
        ? " · at the end"
        : "";
    items.push({
      calls: [...targets, call],
      label: nameOf(call.command) + where,
      reason: call.reason ?? targets.at(-1)?.reason,
      keep: true,
    });
    targets = [];
  }
  return items;
}

function setSelection(editor: Editor, base: Base) {
  const size = editor.state.doc.content.size;
  const clamp = (n: number) => Math.max(0, Math.min(n, size));
  const { doc } = editor.state;
  const sel = TextSelection.between(doc.resolve(clamp(base.from)), doc.resolve(clamp(base.to)));
  editor.view.dispatch(editor.state.tr.setSelection(sel).setMeta("addToHistory", false));
}

/** Put the base document and selection back, outside undo history. */
export function restoreBase(editor: Editor, base: Base) {
  revertAiRecording(editor.view);
  setSelection(editor, base);
}

/**
 * Show the kept calls applied to the base document, all through registry commands.
 * Runs outside undo history; returns each item with its result.
 */
export async function previewItems(
  editor: Editor,
  base: Base,
  items: ReviewItem[],
): Promise<ReviewItem[]> {
  restoreBase(editor, base);
  startAiRecording(editor.view);
  const out: ReviewItem[] = [];
  try {
    for (const item of items) {
      if (!item.keep) {
        out.push({ ...item, ok: undefined, error: undefined });
        continue;
      }
      let error: string | undefined;
      for (const call of item.calls) {
        const res = await executeCommand(editor, call.command, call.args, { ignoreReadOnly: true });
        if (!res.ok) {
          error = res.error;
          break;
        }
      }
      out.push({ ...item, ok: !error, error });
    }
  } finally {
    pauseAiRecording(editor.view);
  }
  return out;
}

/** Keep the previewed result as one undoable step. */
export function commitPreview(editor: Editor) {
  commitAiRecording(editor.view);
}
