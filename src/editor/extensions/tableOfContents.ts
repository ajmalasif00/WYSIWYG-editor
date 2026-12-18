import { Node } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    tableOfContents: {
      insertTableOfContents: () => ReturnType;
    };
  }
}

export type TocEntry = { level: number; text: string; pos: number };

export function collectHeadings(doc: PMNode): TocEntry[] {
  const out: TocEntry[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      out.push({ level: node.attrs.level, text: node.textContent, pos });
      return false;
    }
    return node.isBlock && !node.isTextblock;
  });
  return out;
}

/**
 * A live table of contents. The list is rebuilt after updates settle, on an animation
 * frame and never inside the transaction itself (hard rule 5).
 */
export const TableOfContents = Node.create({
  name: "tableOfContents",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  parseHTML: () => [{ tag: "nav[data-toc]" }],
  renderHTML: () => ["nav", { "data-toc": "", class: "cx-toc", "aria-label": "Table of contents" }],

  addCommands() {
    return {
      insertTableOfContents:
        () =>
        ({ commands }) =>
          commands.insertContent({ type: this.name }),
    };
  },

  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement("nav");
      dom.className = "cx-toc";
      dom.setAttribute("aria-label", "Table of contents");
      dom.contentEditable = "false";
      const title = document.createElement("p");
      title.className = "cx-toc-title";
      title.textContent = "Contents";
      const list = document.createElement("ol");
      dom.append(title, list);

      let last = "";
      let frame = 0;
      const rebuild = () => {
        frame = 0;
        const entries = collectHeadings(editor.state.doc);
        const key = entries.map((e) => `${e.level}:${e.pos}:${e.text}`).join("|");
        if (key === last) return;
        last = key;
        list.replaceChildren(
          ...(entries.length
            ? entries.map((e) => {
                const li = document.createElement("li");
                li.style.setProperty("--cx-toc-level", String(e.level - 1));
                const a = document.createElement("button");
                a.type = "button";
                a.textContent = e.text || "Untitled heading";
                a.addEventListener("click", () => {
                  const { view } = editor;
                  const tr = view.state.tr.setSelection(
                    TextSelection.create(view.state.doc, e.pos + 1),
                  );
                  view.dispatch(tr.scrollIntoView());
                  view.focus();
                });
                li.append(a);
                return li;
              })
            : [
                Object.assign(document.createElement("li"), {
                  className: "cx-toc-empty",
                  textContent: "Add headings to build the contents.",
                }),
              ]),
        );
      };
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(rebuild);
      };
      editor.on("update", schedule);
      rebuild();
      return {
        dom,
        ignoreMutation: () => true,
        destroy() {
          editor.off("update", schedule);
          if (frame) cancelAnimationFrame(frame);
        },
      };
    };
  },
});
