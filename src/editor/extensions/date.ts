import { Node, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    date: {
      insertDate: (date?: string) => ReturnType;
      updateDate: (date: string) => ReturnType;
    };
  }
}

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function formatDate(iso: string, locale?: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(y, m - 1, d));
}

/** Inline date chip stored as an ISO date (yyyy-mm-dd). */
export const DateNode = Node.create({
  name: "date",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return { date: { default: null, parseHTML: (el) => el.getAttribute("datetime") } };
  },
  parseHTML: () => [{ tag: "time[datetime][data-date]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "time",
    mergeAttributes(HTMLAttributes, {
      "data-date": "",
      class: "cx-date",
      datetime: node.attrs.date,
    }),
    formatDate(node.attrs.date ?? ""),
  ],
  renderText: ({ node }) => formatDate(node.attrs.date ?? ""),

  addCommands() {
    return {
      insertDate:
        (date) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { date: date ?? todayIso() } }),
      updateDate:
        (date) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, { date }),
    };
  },
});
