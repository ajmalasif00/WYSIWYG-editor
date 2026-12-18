import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { Step } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";

/**
 * AI preview recording. While the AI previews its changes, transactions stay out of undo
 * history and their steps are recorded. Reverting applies the exact inverse steps (not a
 * whole-document replace), so earlier undo history maps through cleanly. Committing replays
 * the recorded steps as one transaction: one Undo removes the whole AI edit.
 */
type Recording = { forward: Step[]; inverse: Step[] };
const recording = new WeakMap<EditorView, Recording>();
const active = new WeakSet<EditorView>();

export function startAiRecording(view: EditorView) {
  if (!recording.has(view)) recording.set(view, { forward: [], inverse: [] });
  active.add(view);
}

export function pauseAiRecording(view: EditorView) {
  active.delete(view);
}

/** Undo everything recorded, outside history. Returns the forward steps that were undone. */
export function revertAiRecording(view: EditorView): Step[] {
  const rec = recording.get(view);
  recording.delete(view);
  active.delete(view);
  if (!rec || rec.inverse.length === 0) return rec?.forward ?? [];
  const tr = view.state.tr;
  for (let i = rec.inverse.length - 1; i >= 0; i--) tr.step(rec.inverse[i]);
  view.dispatch(tr.setMeta("addToHistory", false));
  return rec.forward;
}

/** Keep the recorded changes as a single undoable step. */
export function commitAiRecording(view: EditorView) {
  const forward = revertAiRecording(view);
  if (forward.length === 0) return;
  const tr = view.state.tr;
  for (const s of forward) tr.step(s);
  view.dispatch(tr);
}

export const AiPreview = Extension.create({
  name: "aiPreview",
  addProseMirrorPlugins() {
    const view = () => this.editor.view;
    return [
      new Plugin({
        filterTransaction(tr) {
          if (active.has(view())) tr.setMeta("addToHistory", false);
          return true;
        },
        appendTransaction(trs) {
          const v = view();
          const rec = active.has(v) ? recording.get(v) : undefined;
          if (!rec) return null;
          for (const tr of trs) {
            tr.steps.forEach((step, i) => {
              rec.forward.push(step);
              rec.inverse.push(step.invert(tr.docs[i]));
            });
          }
          return null;
        },
      }),
    ];
  },
});
