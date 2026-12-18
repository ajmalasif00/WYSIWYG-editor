import { Node, mergeAttributes, wrappingInputRule } from "@tiptap/core";
import { CALLOUT_ICONS, CALLOUT_VARIANTS, type CalloutVariant } from "../palette";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (attrs?: { variant?: CalloutVariant; icon?: string }) => ReturnType;
      toggleCallout: (attrs?: { variant?: CalloutVariant; icon?: string }) => ReturnType;
      updateCallout: (attrs: { variant?: CalloutVariant; icon?: string }) => ReturnType;
      unsetCallout: () => ReturnType;
    };
  }
}

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (el) => {
          const v = el.getAttribute("data-variant") as CalloutVariant;
          return CALLOUT_VARIANTS.includes(v) ? v : "info";
        },
        renderHTML: (a) => ({ "data-variant": a.variant }),
      },
      icon: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-icon"),
        renderHTML: (a) => (a.icon ? { "data-icon": a.icon } : {}),
      },
    };
  },

  parseHTML: () => [{ tag: "div[data-callout]", contentElement: ".cx-callout-body" }],

  renderHTML({ node, HTMLAttributes }) {
    const icon = node.attrs.icon ?? CALLOUT_ICONS[node.attrs.variant as CalloutVariant];
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-callout": "", class: "cx-callout" }),
      ["span", { class: "cx-callout-icon", contenteditable: "false", "aria-hidden": "true" }, icon],
      ["div", { class: "cx-callout-body" }, 0],
    ];
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) =>
          commands.wrapIn(this.name, attrs),
      toggleCallout:
        (attrs) =>
        ({ commands }) =>
          commands.toggleWrap(this.name, attrs),
      updateCallout:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },

  addInputRules() {
    // "!> " at the start of a line
    return [wrappingInputRule({ find: /^!>\s$/, type: this.type })];
  },
});
