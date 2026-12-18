import { getHTMLFromFragment } from "@tiptap/core";
import { Fragment, type Mark, type Node as PMNode, type Schema } from "@tiptap/pm/model";

/**
 * Document → Markdown (CommonMark + GFM: tables, task lists, strikethrough; GitHub alerts for
 * callouts; `$…$` / `$$…$$` math; `==…==` highlight).
 *
 * Anything Markdown cannot say (alignment, indent, colours, columns, toggles, media sizes,
 * merged table cells…) is written as the node's own HTML, which Markdown allows and our
 * importer parses back. So export → import is lossless for every node, and plain Markdown
 * where the format can express it.
 */

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);

const ALERT: Record<string, string> = {
  info: "NOTE",
  success: "TIP",
  warning: "WARNING",
  danger: "CAUTION",
};

const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/([*_`[\]<>~$|])/g, "\\$1")
    .replace(/==/g, "=\\=");

const escapeLineStart = (s: string) =>
  s.replace(/^(\s*)([#>+-]|\d+[.)])(?=\s)/, "$1\\$2").replace(/^(\s*)(=+|-{3,})\s*$/, "$1\\$2");

/** A link destination: parentheses escaped, spaces encoded (Markdown importers encode them anyway). */
const linkDest = (url: string) => url.replace(/\s/g, "%20").replace(/([()<>\\])/g, "\\$1");

const escAttr = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Marks Markdown writes with its own syntax, outermost first. Others become inline HTML. */
const MD_MARKS = ["link", "bold", "italic", "strike", "code"] as const;
const HTML_MARKS: Record<string, (m: Mark) => [string, string]> = {
  underline: () => ["<u>", "</u>"],
  subscript: () => ["<sub>", "</sub>"],
  superscript: () => ["<sup>", "</sup>"],
  kbd: () => ["<kbd>", "</kbd>"],
  textColor: (m) => [`<span data-text-color="${escAttr(String(m.attrs.color))}">`, "</span>"],
};

const rank = (m: Mark) => {
  const i = (MD_MARKS as readonly string[]).indexOf(m.type.name);
  return i === -1 ? 10 : i;
};

function open(m: Mark): string {
  switch (m.type.name) {
    case "link":
      return "[";
    case "bold":
      return "**";
    case "italic":
      return "*";
    case "strike":
      return "~~";
    case "highlight":
      return m.attrs.color && m.attrs.color !== "yellow"
        ? `<mark data-color="${escAttr(m.attrs.color)}">`
        : "==";
    default:
      return HTML_MARKS[m.type.name]?.(m)[0] ?? "";
  }
}

function close(m: Mark): string {
  switch (m.type.name) {
    case "link": {
      const title = m.attrs.title ? ` "${String(m.attrs.title).replace(/"/g, '\\"')}"` : "";
      return `](${linkDest(String(m.attrs.href))}${title})`;
    }
    case "bold":
      return "**";
    case "italic":
      return "*";
    case "strike":
      return "~~";
    case "highlight":
      return m.attrs.color && m.attrs.color !== "yellow" ? "</mark>" : "==";
    default:
      return HTML_MARKS[m.type.name]?.(m)[1] ?? "";
  }
}

function codeSpan(text: string): string {
  const runs = text.match(/`+/g) ?? [];
  const fence = "`".repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

export class MarkdownSerializer {
  constructor(private schema: Schema) {}

  /**
   * A node as its own HTML, on one line: a blank line would end a Markdown HTML block early.
   * `&#10;` decodes back to a newline in text (code) and attributes (LaTeX) alike.
   */
  html(node: PMNode): string {
    return getHTMLFromFragment(Fragment.from(node), this.schema).replace(/\r?\n/g, "&#10;");
  }

  /** Inline content: marks open and close across adjacent text, with whitespace kept outside. */
  inline(parent: PMNode): string {
    let out = "";
    const active: Mark[] = [];
    const closeTo = (keep: number) => {
      while (active.length > keep) out += close(active.pop()!);
    };
    parent.forEach((child) => {
      if (!child.isText) {
        closeTo(0);
        out += this.inlineNode(child);
        return;
      }
      const marks = [...child.marks].sort((a, b) => rank(a) - rank(b));
      const code = marks.find((m) => m.type.name === "code");
      const outer = marks.filter((m) => m.type.name !== "code");
      let same = 0;
      while (same < active.length && same < outer.length && active[same].eq(outer[same])) same++;
      const text = child.text ?? "";
      const lead = code ? "" : (/^\s*/.exec(text)?.[0] ?? "");
      const trail = code ? "" : (/\s*$/.exec(text.slice(lead.length))?.[0] ?? "");
      const core = text.slice(lead.length, text.length - trail.length);
      closeTo(same);
      out += lead;
      for (const m of outer.slice(same)) {
        out += open(m);
        active.push(m);
      }
      out += code ? codeSpan(core) : escapeText(core);
      if (trail) {
        closeTo(0);
        out += trail;
      }
    });
    closeTo(0);
    return out;
  }

  inlineNode(node: PMNode): string {
    switch (node.type.name) {
      case "hardBreak":
        return "\\\n";
      case "image":
        return this.image(node);
      case "inlineEquation":
        return `$${node.attrs.latex}$`;
      default:
        return this.html(node);
    }
  }

  image(node: PMNode): string {
    const { src, alt, title, width, align } = node.attrs as Record<string, string | null>;
    if (width || (align && align !== "center")) return this.html(node);
    const t = title ? ` "${title.replace(/"/g, '\\"')}"` : "";
    return `![${escapeText(alt ?? "")}](${linkDest(String(src))}${t})`;
  }

  /** True when a textblock carries formatting Markdown cannot express. */
  styled(node: PMNode): boolean {
    const a = node.attrs as Record<string, unknown>;
    return (
      (!!a.textAlign && a.textAlign !== "left") || !!a.indent || !!a.lineSpacing || !!a.listStyle
    );
  }

  block(node: PMNode, ctx: { tight?: boolean } = {}): string {
    const name = node.type.name;
    if (this.styled(node)) return this.html(node);
    switch (name) {
      case "paragraph": {
        const text = this.inline(node);
        return text ? escapeLineStart(text) : ctx.tight ? "" : "<p></p>";
      }
      case "heading":
        return `${"#".repeat(node.attrs.level)} ${this.inline(node)}`;
      case "blockquote":
        return this.quote(this.blocks(node));
      case "codeBlock": {
        const text = node.textContent;
        const runs = text.match(/`{3,}/g) ?? [];
        const fence = "`".repeat(Math.max(3, ...runs.map((r) => r.length + 1)));
        return `${fence}${node.attrs.language ?? ""}\n${text}\n${fence}`;
      }
      case "horizontalRule":
        return "---";
      case "bulletList":
      case "orderedList":
      case "taskList":
        return this.list(node);
      case "image":
        return this.image(node);
      case "blockEquation":
        return `$$\n${node.attrs.latex}\n$$`;
      case "callout":
        if (node.attrs.icon) return this.html(node);
        return this.quote(`[!${ALERT[node.attrs.variant] ?? "NOTE"}]\n${this.blocks(node)}`);
      case "table":
        return this.table(node);
      default:
        return this.html(node);
    }
  }

  quote(md: string): string {
    return md
      .split("\n")
      .map((l) => (l ? `> ${l}` : ">"))
      .join("\n");
  }

  blocks(parent: PMNode, ctx: { tight?: boolean } = {}): string {
    const parts: string[] = [];
    parent.forEach((child) => parts.push(this.block(child, ctx)));
    return parts.join("\n\n");
  }

  list(node: PMNode): string {
    const ordered = node.type.name === "orderedList";
    const start = ordered ? Number(node.attrs.start ?? 1) : 1;
    const items: string[] = [];
    let n = start;
    node.forEach((item) => {
      let marker = ordered ? `${n++}.` : "-";
      if (node.type.name === "taskList") marker = `- [${item.attrs.checked ? "x" : " "}]`;
      const pad = " ".repeat(ordered ? marker.length + 1 : 2);
      // Keep lists tight: a nested list follows its item's text on the next line.
      const parts: string[] = [];
      item.forEach((child, _o, i) => {
        const md = this.block(child, { tight: true });
        const nested = i > 0 && LIST_TYPES.has(child.type.name);
        parts.push(i === 0 ? md : `${nested ? "\n" : "\n\n"}${md}`);
      });
      const body = parts.join("");
      const [first, ...rest] = body.split("\n");
      items.push(
        `${marker}${first ? ` ${first}` : ""}${rest.length ? "\n" + rest.map((l) => (l ? pad + l : l)).join("\n") : ""}`,
      );
    });
    return items.join("\n");
  }

  /** GFM pipe table when every cell is one plain paragraph and only the first row is header. */
  table(node: PMNode): string {
    const rows: PMNode[] = [];
    node.forEach((r) => rows.push(r));
    const simple = rows.every((row, i) => {
      let ok = true;
      row.forEach((cell) => {
        const a = cell.attrs as Record<string, unknown>;
        const header = cell.type.name === "tableHeader";
        if ((a.colspan as number) > 1 || (a.rowspan as number) > 1 || (i === 0) !== header)
          ok = false;
        if (
          cell.childCount !== 1 ||
          cell.firstChild!.type.name !== "paragraph" ||
          this.styled(cell.firstChild!)
        )
          ok = false;
      });
      return ok;
    });
    if (!simple || rows.length < 1) return this.html(node);
    const line = (row: PMNode) => {
      const cells: string[] = [];
      row.forEach((c) => cells.push(this.inline(c.firstChild!).replace(/\n/g, " ")));
      return `| ${cells.join(" | ")} |`;
    };
    const head = line(rows[0]);
    const sep = `| ${Array.from({ length: rows[0].childCount }, () => "---").join(" | ")} |`;
    return [head, sep, ...rows.slice(1).map(line)].join("\n");
  }

  serialize(doc: PMNode): string {
    // Trailing empty paragraphs (the editor keeps one) are not content.
    const kids: PMNode[] = [];
    doc.forEach((c) => kids.push(c));
    while (kids.length && kids.at(-1)!.type.name === "paragraph" && kids.at(-1)!.content.size === 0)
      kids.pop();
    return kids.map((c) => this.block(c)).join("\n\n") + "\n";
  }
}

export function toMarkdown(doc: PMNode, schema: Schema): string {
  return new MarkdownSerializer(schema).serialize(doc);
}
