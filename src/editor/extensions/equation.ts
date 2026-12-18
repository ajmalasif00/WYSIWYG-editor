import { Node, mergeAttributes, nodeInputRule, type NodeViewRendererProps } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    equation: {
      insertInlineEquation: (latex?: string) => ReturnType;
      insertBlockEquation: (latex?: string) => ReturnType;
      updateEquation: (latex: string) => ReturnType;
    };
  }
}

/** Ask the UI to open an editor for the node at `pos`. Surfaces listen on the editor DOM. */
export const EDIT_NODE_EVENT = "compose:edit-node";
export type EditNodeDetail = { pos: number; type: string };

type Katex = { renderToString: (tex: string, options?: Record<string, unknown>) => string };
let katexPromise: Promise<Katex> | null = null;
/** KaTeX loads on first render of an equation (hard rule 5). MathML output needs no CSS or fonts. */
export const loadKatex = () =>
  (katexPromise ??= import("katex").then((m) => (m.default ?? m) as Katex));

export function renderLatex(katex: Katex, latex: string, displayMode: boolean): string {
  return katex.renderToString(latex || "\\square", {
    output: "mathml",
    throwOnError: false,
    displayMode,
  });
}

function equationView(displayMode: boolean) {
  return ({ node, getPos, editor }: NodeViewRendererProps) => {
    const dom = document.createElement(displayMode ? "div" : "span");
    dom.className = displayMode ? "cx-equation cx-equation-block" : "cx-equation";
    // An image with a spoken label: the visible rendering is MathML, so a button whose label
    // differs from its text would fail label-in-name (WCAG 2.5.3). Click still opens the editor.
    dom.setAttribute("role", "img");
    dom.tabIndex = -1;
    let latex = node.attrs.latex as string;
    const paint = () => {
      dom.setAttribute("aria-label", `Equation: ${latex || "empty"}`);
      dom.textContent = latex || "Equation";
      loadKatex().then((k) => {
        dom.innerHTML = renderLatex(k, latex, displayMode);
      });
    };
    paint();
    dom.addEventListener("click", () => {
      const pos = typeof getPos === "function" ? getPos() : undefined;
      if (pos == null || !editor.isEditable) return;
      editor.view.dom.dispatchEvent(
        new CustomEvent<EditNodeDetail>(EDIT_NODE_EVENT, {
          detail: { pos, type: node.type.name },
          bubbles: true,
        }),
      );
    });
    return {
      dom,
      update(next: typeof node) {
        if (next.type !== node.type) return false;
        if (next.attrs.latex !== latex) {
          latex = next.attrs.latex;
          paint();
        }
        return true;
      },
      ignoreMutation: () => true,
    };
  };
}

const latexAttr = {
  latex: {
    default: "",
    parseHTML: (el: HTMLElement) => el.getAttribute("data-latex") ?? "",
    renderHTML: (a: Record<string, unknown>) => ({ "data-latex": a.latex }),
  },
};

export const InlineEquation = Node.create({
  name: "inlineEquation",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => latexAttr,
  parseHTML: () => [{ tag: "span[data-equation]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "span",
    mergeAttributes(HTMLAttributes, { "data-equation": "", class: "cx-equation" }),
    node.attrs.latex,
  ],
  renderText: ({ node }) => `$${node.attrs.latex}$`,
  addNodeView: () => equationView(false),
  addCommands() {
    return {
      insertInlineEquation:
        (latex = "") =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { latex } }),
      updateEquation:
        (latex) =>
        ({ state, tr, dispatch }) => {
          const sel = state.selection as { node?: { type: { name: string }; attrs: object } };
          if (!sel.node || !["inlineEquation", "blockEquation"].includes(sel.node.type.name))
            return false;
          if (dispatch)
            dispatch(
              tr.setNodeMarkup(state.selection.from, undefined, { ...sel.node.attrs, latex }),
            );
          return true;
        },
    };
  },
  addInputRules() {
    return [
      nodeInputRule({
        find: /(?:^|\s)(\$([^$\s][^$]*[^$\s]|[^$\s])\$)$/,
        type: this.type,
        getAttributes: (m) => ({ latex: m[2] }),
      }),
    ];
  },
});

export const BlockEquation = Node.create({
  name: "blockEquation",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => latexAttr,
  parseHTML: () => [{ tag: "div[data-equation]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "div",
    mergeAttributes(HTMLAttributes, {
      "data-equation": "",
      class: "cx-equation cx-equation-block",
    }),
    node.attrs.latex,
  ],
  renderText: ({ node }) => `$$${node.attrs.latex}$$`,
  addNodeView: () => equationView(true),
  addCommands() {
    return {
      insertBlockEquation:
        (latex = "") =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { latex } }),
    };
  },
  addInputRules() {
    return [nodeInputRule({ find: /^\$\$\s$/, type: this.type })];
  },
});
