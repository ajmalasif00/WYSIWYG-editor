import { Mark, markInputRule, markPasteRule, mergeAttributes } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import { isColorName, type ColorName } from "../palette";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    keyboardInput: {
      toggleKeyboardInput: () => ReturnType;
    };
    textColor: {
      setTextColor: (color: ColorName) => ReturnType;
      unsetTextColor: () => ReturnType;
    };
  }
}

/** Keyboard input (<kbd>). */
export const KeyboardInput = Mark.create({
  name: "kbd",
  excludes: "code",
  parseHTML: () => [{ tag: "kbd" }],
  renderHTML: ({ HTMLAttributes }) => ["kbd", mergeAttributes(HTMLAttributes), 0],
  addCommands() {
    return {
      toggleKeyboardInput:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Shift-k": () => this.editor.commands.toggleKeyboardInput() };
  },
  addInputRules() {
    return [markInputRule({ find: /(?:^|\s)(\[\[([^\]]+)\]\])$/, type: this.type })];
  },
  addPasteRules() {
    return [markPasteRule({ find: /(?:^|\s)(\[\[([^\]]+)\]\])/g, type: this.type })];
  },
});

/** Text colour stored as a palette name. */
export const TextColor = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => {
          const c = el.getAttribute("data-text-color");
          return isColorName(c) ? c : null;
        },
        renderHTML: (a) => (a.color ? { "data-text-color": a.color } : {}),
      },
    };
  },
  parseHTML: () => [{ tag: "span[data-text-color]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes), 0],
  addCommands() {
    return {
      setTextColor:
        (color) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      unsetTextColor:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

/** Highlight stored as a palette name (data-color), never a raw colour. */
export const NamedHighlight = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: "yellow",
        parseHTML: (el) => {
          const c = el.getAttribute("data-color");
          return isColorName(c) ? c : "yellow";
        },
        renderHTML: (a) => ({ "data-color": a.color ?? "yellow" }),
      },
    };
  },
}).configure({ multicolor: true });
