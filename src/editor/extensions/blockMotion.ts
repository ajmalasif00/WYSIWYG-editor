import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { dropPoint } from "@tiptap/pm/transform";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { riseIn, settle } from "@/motion";

/**
 * Block motion (DESIGN.md "Motion" catalogue), all off the typing path:
 * - Block inserted from a surface: fade and rise 4 px (armed per command, never while typing).
 * - Drag start: the source block dims through a node decoration (no DOM mutation by us).
 * - Drag over: a drop line that slides between slots (replaces ProseMirror's dropcursor,
 *   which jumps by rewriting top/left).
 * - Drop: the moved block settles with a short ease-out.
 * Animations on engine-owned nodes use WAAPI only, which writes nothing to the DOM.
 */

const key = new PluginKey<DecorationSet>("composeBlockMotion");
const armed = new WeakMap<EditorView, number>();

/** The next document change from this view animates the top-level blocks it creates. */
export function armBlockMotion(view: EditorView) {
  armed.set(view, performance.now());
}

/** Mark the block at `pos` as the drag source (or clear with null). */
export function setDragSource(view: EditorView, pos: number | null) {
  view.dispatch(view.state.tr.setMeta(key, pos).setMeta("addToHistory", false));
}

function sourceDecorations(state: EditorState, pos: number | null): DecorationSet {
  if (pos == null) return DecorationSet.empty;
  const node = state.doc.nodeAt(pos);
  if (!node) return DecorationSet.empty;
  return DecorationSet.create(state.doc, [
    Decoration.node(pos, pos + node.nodeSize, { class: "cx-drag-source" }),
  ]);
}

/**
 * Offsets of top-level children of `doc` that `prev` did not have. Identity is counted, not just
 * checked, because duplicating a block inserts the same node object twice. Children only, never
 * a document walk.
 */
export function newTopLevel(prev: PMNode, doc: PMNode, limit = 4): number[] {
  const old = new Map<PMNode, number>();
  prev.forEach((n) => old.set(n, (old.get(n) ?? 0) + 1));
  const out: number[] = [];
  doc.forEach((n, offset) => {
    const left = old.get(n) ?? 0;
    if (left > 0) old.set(n, left - 1);
    else if (out.length < limit) out.push(offset);
  });
  // A whole-document replacement (setContent, import) is not an insertion.
  return out.length === doc.childCount && doc.childCount > 1 ? [] : out;
}

class DropLine {
  el: HTMLDivElement | null = null;
  pos: number | null = null;
  timer = 0;
  constructor(private view: EditorView) {}

  target(e: DragEvent): number | null {
    const at = this.view.posAtCoords({ left: e.clientX, top: e.clientY });
    if (!at) return null;
    const node = at.inside >= 0 ? this.view.state.doc.nodeAt(at.inside) : null;
    const disabled = node?.type.spec.disableDropCursor;
    if (typeof disabled === "function" ? disabled(this.view, at, e) : disabled) return null;
    const slice = this.view.dragging?.slice;
    return slice ? (dropPoint(this.view.state.doc, at.pos, slice) ?? at.pos) : at.pos;
  }

  show(pos: number | null) {
    if (pos === this.pos) return;
    this.pos = pos;
    if (pos == null) {
      this.el?.removeAttribute("data-visible");
      return;
    }
    this.place();
  }

  place() {
    if (this.pos == null) return;
    const { view } = this;
    const parent = view.dom.offsetParent as HTMLElement | null;
    if (!parent) return;
    const $pos = view.state.doc.resolve(this.pos);
    const isBlock = !$pos.parent.inlineContent;
    let rect: { left: number; top: number; width: number; height: number } | null = null;
    if (isBlock && ($pos.nodeBefore || $pos.nodeAfter)) {
      const node = view.nodeDOM(this.pos - ($pos.nodeBefore?.nodeSize ?? 0)) as HTMLElement | null;
      if (node?.getBoundingClientRect) {
        const r = node.getBoundingClientRect();
        let top = $pos.nodeBefore ? r.bottom : r.top;
        const after =
          $pos.nodeBefore && $pos.nodeAfter ? (view.nodeDOM(this.pos) as HTMLElement | null) : null;
        if (after?.getBoundingClientRect) top = (top + after.getBoundingClientRect().top) / 2;
        rect = { left: r.left, top: top - 1, width: r.width, height: 2 };
      }
    }
    if (!rect) {
      const c = view.coordsAtPos(this.pos);
      rect = { left: c.left - 1, top: c.top, width: 2, height: c.bottom - c.top };
    }
    const p = parent.getBoundingClientRect();
    const x = rect.left - p.left + parent.scrollLeft;
    const y = rect.top - p.top + parent.scrollTop;
    let el = this.el;
    const fresh = !el || !el.hasAttribute("data-visible");
    if (!el) {
      el = this.el = document.createElement("div");
      el.className = "cx-drop-line";
      el.setAttribute("aria-hidden", "true");
      parent.appendChild(el);
    }
    // First placement jumps; later ones slide (transform transition in ui.css).
    el.toggleAttribute("data-fresh", fresh);
    el.dataset.kind = isBlock ? "block" : "inline";
    el.style.width = `${rect.width}px`;
    el.style.height = `${rect.height}px`;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (fresh) void el.offsetWidth;
    el.setAttribute("data-visible", "");
    el.removeAttribute("data-fresh");
  }

  hideSoon(ms: number) {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.show(null), ms);
  }

  destroy() {
    clearTimeout(this.timer);
    this.el?.remove();
  }
}

export const BlockMotion = Extension.create({
  name: "blockMotion",

  addProseMirrorPlugins() {
    let line: DropLine | null = null;
    let dropped = false;

    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set, _old, state) {
            const meta = tr.getMeta(key) as number | null | undefined;
            if (meta !== undefined) return sourceDecorations(state, meta);
            if (tr.getMeta("uiEvent") === "drop") return DecorationSet.empty;
            return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
          },
        },
        props: {
          decorations: (state) => key.getState(state),
          handleDOMEvents: {
            dragover(view, e) {
              if (!view.editable) return false;
              const pos = line?.target(e) ?? null;
              if (pos != null) {
                line?.show(pos);
                line?.hideSoon(5000);
              }
              return false;
            },
            dragleave(view, e) {
              if (!view.dom.contains(e.relatedTarget as Node | null)) line?.show(null);
              return false;
            },
            drop() {
              dropped = true;
              line?.hideSoon(20);
              return false;
            },
            dragend(view) {
              line?.hideSoon(20);
              if (key.getState(view.state) !== DecorationSet.empty) setDragSource(view, null);
              return false;
            },
          },
        },
        view(view) {
          line = new DropLine(view);
          return {
            update(view, prev) {
              if (prev.doc === view.state.doc) return;
              if (line?.pos != null) line.place();
              if (dropped) {
                dropped = false;
                const sel = view.state.selection;
                const pos =
                  sel instanceof NodeSelection
                    ? sel.from
                    : sel.$from.depth >= 1
                      ? sel.$from.before(1)
                      : -1;
                if (pos < 0) return;
                const dom = view.nodeDOM(pos);
                if (dom instanceof HTMLElement) settle(dom);
                return;
              }
              const t = armed.get(view);
              if (t === undefined) return;
              armed.delete(view);
              if (performance.now() - t > 1000) return;
              for (const pos of newTopLevel(prev.doc, view.state.doc)) {
                const dom = view.nodeDOM(pos);
                if (dom instanceof HTMLElement) riseIn(dom);
              }
            },
            destroy() {
              line?.destroy();
              line = null;
            },
          };
        },
      }),
    ];
  },
});
