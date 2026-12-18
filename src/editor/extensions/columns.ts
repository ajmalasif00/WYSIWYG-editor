import { Node, mergeAttributes } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import { Selection } from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      setColumns: (count?: number) => ReturnType;
      unsetColumns: () => ReturnType;
    };
  }
}

export const MIN_COLUMNS = 2;
export const MAX_COLUMNS = 4;

export const Column = Node.create({
  name: "column",
  content: "block+",
  isolating: true,
  defining: true,
  parseHTML: () => [{ tag: "div[data-column]" }],
  renderHTML: ({ HTMLAttributes }) => [
    "div",
    mergeAttributes(HTMLAttributes, { "data-column": "", class: "cx-column" }),
    0,
  ],
});

export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: `column{${MIN_COLUMNS},${MAX_COLUMNS}}`,
  isolating: true,

  parseHTML: () => [{ tag: "div[data-columns]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "div",
    mergeAttributes(HTMLAttributes, {
      "data-columns": node.childCount,
      class: "cx-columns",
      style: `--cx-cols: ${node.childCount}`,
    }),
    0,
  ],

  addCommands() {
    return {
      /** Wrap the current top-level block in `count` columns; the block goes in the first. */
      setColumns:
        (count = 2) =>
        ({ state, tr, dispatch }) => {
          const n = Math.max(MIN_COLUMNS, Math.min(MAX_COLUMNS, count));
          const { $from } = state.selection;
          const schema = state.schema;
          // Existing columns: change the count.
          for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (node.type.name !== this.name) continue;
            const kids: ReturnType<typeof schema.nodes.column.create>[] = [];
            node.forEach((c) => kids.push(c));
            while (kids.length < n)
              kids.push(schema.nodes.column.create(null, schema.nodes.paragraph.create()));
            while (kids.length > n) {
              const last = kids.pop()!;
              const prev = kids[kids.length - 1];
              kids[kids.length - 1] = prev.copy(prev.content.append(last.content));
            }
            if (dispatch) {
              tr.replaceWith($from.before(d), $from.after(d), this.type.create(node.attrs, kids));
              tr.setSelection(
                Selection.near(tr.doc.resolve(Math.min($from.pos, tr.doc.content.size))),
              );
              dispatch(tr);
            }
            return true;
          }
          if ($from.depth < 1) return false;
          const start = $from.before(1);
          const end = $from.after(1);
          const block = $from.node(1);
          const cols = [schema.nodes.column.create(null, block)];
          for (let i = 1; i < n; i++)
            cols.push(schema.nodes.column.create(null, schema.nodes.paragraph.create()));
          if (dispatch) {
            tr.replaceWith(start, end, this.type.create(null, cols));
            // Keep the caret in the moved block (now two levels deeper).
            tr.setSelection(
              Selection.near(tr.doc.resolve(Math.min($from.pos + 2, tr.doc.content.size))),
            );
            dispatch(tr.scrollIntoView());
          }
          return true;
        },
      /** Replace the surrounding columns with their contents, in order. */
      unsetColumns:
        () =>
        ({ state, tr, dispatch }) => {
          const { $from } = state.selection;
          for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (node.type.name !== this.name) continue;
            let content = Fragment.empty;
            node.forEach((col) => (content = content.append(col.content)));
            if (dispatch) dispatch(tr.replaceWith($from.before(d), $from.after(d), content));
            return true;
          }
          return false;
        },
    };
  },
});
