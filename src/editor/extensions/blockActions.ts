import { Extension } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";
import {
  NodeSelection,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blockActions: {
      moveBlockUp: () => ReturnType;
      moveBlockDown: () => ReturnType;
      duplicateBlock: () => ReturnType;
      deleteBlock: () => ReturnType;
      selectBlock: () => ReturnType;
      clearFormatting: () => ReturnType;
    };
  }
}

/** Containers whose children can be reordered, duplicated and deleted as blocks. */
const CONTAINERS = new Set([
  "doc",
  "column",
  "callout",
  "detailsContent",
  "blockquote",
  "bulletList",
  "orderedList",
  "taskList",
]);

export type BlockRange = {
  depth: number;
  from: number;
  to: number;
  index: number;
  parentCount: number;
};

/** The innermost reorderable block around `$pos` (a list item, a block in a column, or a top-level block). */
export function blockAt($pos: ResolvedPos): BlockRange | null {
  for (let d = $pos.depth; d > 0; d--) {
    const parent = $pos.node(d - 1);
    if (CONTAINERS.has(parent.type.name)) {
      return {
        depth: d,
        from: $pos.before(d),
        to: $pos.after(d),
        index: $pos.index(d - 1),
        parentCount: parent.childCount,
      };
    }
  }
  // Node selection of a top-level atom: $from is at depth 0 before the node.
  const after = $pos.nodeAfter;
  if ($pos.depth === 0 && after) {
    return {
      depth: 1,
      from: $pos.pos,
      to: $pos.pos + after.nodeSize,
      index: $pos.index(0),
      parentCount: $pos.parent.childCount,
    };
  }
  return null;
}

function selectionBlock(state: EditorState) {
  return blockAt(state.selection.$from);
}

function moveBlock(
  state: EditorState,
  tr: Transaction,
  dir: -1 | 1,
  dispatch?: (tr: Transaction) => void,
): boolean {
  const b = selectionBlock(state);
  if (!b) return false;
  const sibling =
    dir < 0 ? state.doc.resolve(b.from).nodeBefore : state.doc.resolve(b.to).nodeAfter;
  if (!sibling) return false;
  if (dispatch) {
    const content = state.doc.slice(b.from, b.to).content;
    const target = dir < 0 ? b.from - sibling.nodeSize : b.from + sibling.nodeSize;
    const anchor = state.selection.anchor - b.from;
    const head = state.selection.head - b.from;
    tr.delete(b.from, b.to).insert(target, content);
    tr.setSelection(
      state.selection instanceof NodeSelection
        ? NodeSelection.create(tr.doc, target)
        : TextSelection.between(tr.doc.resolve(target + anchor), tr.doc.resolve(target + head)),
    );
    dispatch(tr.scrollIntoView());
  }
  return true;
}

export const BlockActions = Extension.create({
  name: "blockActions",

  addCommands() {
    return {
      moveBlockUp:
        () =>
        ({ state, tr, dispatch }) =>
          moveBlock(state, tr, -1, dispatch),
      moveBlockDown:
        () =>
        ({ state, tr, dispatch }) =>
          moveBlock(state, tr, 1, dispatch),
      duplicateBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const b = selectionBlock(state);
          if (!b) return false;
          if (dispatch) {
            const content = state.doc.slice(b.from, b.to).content;
            tr.insert(b.to, content);
            const size = b.to - b.from;
            const offset = state.selection.from - b.from;
            tr.setSelection(Selection.near(tr.doc.resolve(b.to + Math.min(offset, size - 1))));
            dispatch(tr.scrollIntoView());
          }
          return true;
        },
      deleteBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const b = selectionBlock(state);
          if (!b) return false;
          if (dispatch) {
            if (b.parentCount === 1 && b.depth === 1) {
              // Last block in the document: replace with an empty paragraph.
              tr.replaceWith(b.from, b.to, state.schema.nodes.paragraph.create());
            } else {
              tr.delete(b.from, b.to);
            }
            tr.setSelection(
              Selection.near(tr.doc.resolve(Math.min(b.from, tr.doc.content.size)), -1),
            );
            dispatch(tr.scrollIntoView());
          }
          return true;
        },
      selectBlock:
        () =>
        ({ state, tr, dispatch }) => {
          const b = selectionBlock(state);
          if (!b) return false;
          if (dispatch) dispatch(tr.setSelection(NodeSelection.create(state.doc, b.from)));
          return true;
        },
      clearFormatting:
        () =>
        ({ chain }) =>
          chain().unsetAllMarks().run(),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-ArrowUp": () => this.editor.commands.moveBlockUp(),
      "Mod-Shift-ArrowDown": () => this.editor.commands.moveBlockDown(),
      "Mod-d": () => this.editor.commands.duplicateBlock(),
      "Mod-\\": () => this.editor.commands.clearFormatting(),
    };
  },
});
