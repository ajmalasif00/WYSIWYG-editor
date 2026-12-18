import { Extension } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { LINE_SPACINGS, MAX_INDENT, type LineSpacing, type ListStyle } from "../palette";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blockFormat: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
      setLineSpacing: (value: LineSpacing) => ReturnType;
      unsetLineSpacing: () => ReturnType;
      setListStyle: (style: ListStyle) => ReturnType;
    };
  }
}

const TEXT_BLOCKS = ["paragraph", "heading"];
const LISTS = ["bulletList", "orderedList"];
const LIST_ITEMS = ["listItem", "taskItem"];

function setOnTextBlocks(
  state: EditorState,
  tr: Transaction,
  update: (attrs: Record<string, unknown>) => Record<string, unknown> | null,
): boolean {
  let changed = false;
  const { from, to } = state.selection;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!TEXT_BLOCKS.includes(node.type.name)) return true;
    const next = update(node.attrs);
    if (next) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...next });
      changed = true;
    }
    return false;
  });
  return changed;
}

function inListItem(state: EditorState): string | null {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (LIST_ITEMS.includes(name)) return name;
  }
  return null;
}

/** Indent, line spacing and list style as block attributes. */
export const BlockFormat = Extension.create({
  name: "blockFormat",

  addGlobalAttributes() {
    return [
      {
        types: TEXT_BLOCKS,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => Math.min(MAX_INDENT, Number(el.getAttribute("data-indent")) || 0),
            renderHTML: (a) => (a.indent ? { "data-indent": a.indent } : {}),
          },
          lineSpacing: {
            default: null,
            parseHTML: (el) => {
              const v = el.getAttribute("data-line-spacing");
              return LINE_SPACINGS.includes(v as LineSpacing) ? v : null;
            },
            renderHTML: (a) => (a.lineSpacing ? { "data-line-spacing": a.lineSpacing } : {}),
          },
        },
      },
      {
        types: LISTS,
        attributes: {
          listStyle: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-list-style"),
            renderHTML: (a) => (a.listStyle ? { "data-list-style": a.listStyle } : {}),
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      indent:
        () =>
        ({ state, tr, dispatch, commands }) => {
          const item = inListItem(state);
          if (item) return commands.sinkListItem(item);
          const ok = setOnTextBlocks(state, tr, (a) =>
            (a.indent as number) < MAX_INDENT ? { indent: (a.indent as number) + 1 } : null,
          );
          if (ok && dispatch) dispatch(tr);
          return ok;
        },
      outdent:
        () =>
        ({ state, tr, dispatch, commands }) => {
          const item = inListItem(state);
          if (item) return commands.liftListItem(item);
          const ok = setOnTextBlocks(state, tr, (a) =>
            (a.indent as number) > 0 ? { indent: (a.indent as number) - 1 } : null,
          );
          if (ok && dispatch) dispatch(tr);
          return ok;
        },
      setLineSpacing:
        (value) =>
        ({ state, tr, dispatch }) => {
          const ok = setOnTextBlocks(state, tr, () => ({ lineSpacing: value }));
          if (ok && dispatch) dispatch(tr);
          return ok;
        },
      unsetLineSpacing:
        () =>
        ({ state, tr, dispatch }) => {
          const ok = setOnTextBlocks(state, tr, (a) =>
            a.lineSpacing ? { lineSpacing: null } : null,
          );
          if (ok && dispatch) dispatch(tr);
          return ok;
        },
      setListStyle:
        (style) =>
        ({ state, tr, dispatch }) => {
          const { $from } = state.selection;
          for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (LISTS.includes(node.type.name)) {
              if (dispatch)
                dispatch(
                  tr.setNodeMarkup($from.before(d), undefined, { ...node.attrs, listStyle: style }),
                );
              return true;
            }
          }
          return false;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-]": () => this.editor.commands.indent(),
      "Mod-[": () => this.editor.commands.outdent(),
    };
  },
});
