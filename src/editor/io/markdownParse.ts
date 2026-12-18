import { Marked, type TokenizerAndRendererExtension } from "marked";
import { CALLOUT_ICONS, type CalloutVariant } from "@/editor/palette";

/**
 * Markdown → HTML the editor schema understands. marked (GFM) does the parsing; small
 * extensions add `$…$`, `$$…$$` and `==…==`; a DOM pass turns GitHub alerts into callouts and
 * GFM task items into the editor's task list markup. Raw HTML in the Markdown passes through
 * and is parsed by the schema, which keeps only what it knows (no scripts, no handlers).
 */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const blockMath: TokenizerAndRendererExtension = {
  name: "blockMath",
  level: "block",
  start: (src) => src.match(/^\$\$/m)?.index,
  tokenizer(src) {
    const m = /^\$\$[ \t]*\n([\s\S]+?)\n\$\$[ \t]*(?:\n|$)/.exec(src);
    if (m) return { type: "blockMath", raw: m[0], latex: m[1].trim() };
  },
  renderer: (t) => `<div data-equation data-latex="${esc(t.latex)}"></div>\n`,
};

const inlineMath: TokenizerAndRendererExtension = {
  name: "inlineMath",
  level: "inline",
  start: (src) => src.indexOf("$"),
  tokenizer(src) {
    const m = /^\$(?![\s$])((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/.exec(src);
    if (m) return { type: "inlineMath", raw: m[0], latex: m[1] };
  },
  renderer: (t) => `<span data-equation data-latex="${esc(t.latex)}"></span>`,
};

const highlight: TokenizerAndRendererExtension = {
  name: "highlight",
  level: "inline",
  start: (src) => src.indexOf("=="),
  tokenizer(src) {
    const m = /^==(?![\s=])([\s\S]*?[^\s\\])==/.exec(src);
    if (m) return { type: "highlight", raw: m[0], tokens: this.lexer.inlineTokens(m[1]) };
  },
  renderer(t) {
    return `<mark data-color="yellow">${this.parser.parseInline(t.tokens ?? [])}</mark>`;
  },
};

const ALERTS: Record<string, CalloutVariant> = {
  NOTE: "info",
  IMPORTANT: "info",
  TIP: "success",
  WARNING: "warning",
  CAUTION: "danger",
};

/** GitHub alerts (`> [!NOTE]`) → callouts; GFM task items → task list markup. */
function postProcess(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  for (const bq of Array.from(doc.querySelectorAll("blockquote"))) {
    const first = bq.firstElementChild;
    const m = first?.tagName === "P" ? /^\s*\[!(\w+)\]\s*/.exec(first.innerHTML) : null;
    const variant = m && ALERTS[m[1].toUpperCase()];
    if (!first || !m || !variant) continue;
    first.innerHTML = first.innerHTML.slice(m[0].length);
    if (!first.textContent?.trim() && !first.querySelector("img")) first.remove();
    const callout = doc.createElement("div");
    callout.setAttribute("data-callout", "");
    callout.setAttribute("data-variant", variant);
    const icon = doc.createElement("span");
    icon.className = "cx-callout-icon";
    icon.textContent = CALLOUT_ICONS[variant];
    const body = doc.createElement("div");
    body.className = "cx-callout-body";
    body.append(...Array.from(bq.childNodes));
    callout.append(icon, body);
    bq.replaceWith(callout);
  }
  for (const ul of Array.from(doc.querySelectorAll("ul"))) {
    const items = Array.from(ul.children).filter((c) => c.tagName === "LI");
    const isTask = (li: Element) =>
      li.querySelector(
        ":scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]",
      );
    if (!items.length || !items.every(isTask)) continue;
    ul.setAttribute("data-type", "taskList");
    for (const li of items) {
      const box = isTask(li) as HTMLInputElement;
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", String(box.hasAttribute("checked")));
      const after = box.nextSibling;
      if (after?.nodeType === Node.TEXT_NODE)
        after.textContent = (after.textContent ?? "").replace(/^\s+/, "");
      box.remove();
    }
  }
  // marked ends every code block with a newline the document never had.
  for (const code of Array.from(doc.querySelectorAll("pre > code"))) {
    const last = code.lastChild;
    if (last?.nodeType === Node.TEXT_NODE && last.textContent?.endsWith("\n")) {
      last.textContent = last.textContent.slice(0, -1);
    }
  }
  // Block media written inline (an image line, raw <video>, a file link) arrive wrapped in a
  // paragraph; unwrap them so no empty paragraph is left behind.
  const BLOCK_MEDIA = "img, video, audio, a[data-file], div[data-embed]";
  for (const p of Array.from(doc.querySelectorAll("p"))) {
    const kids = Array.from(p.childNodes).filter(
      (n) => n.nodeType !== Node.TEXT_NODE || n.textContent?.trim(),
    );
    if (
      kids.length === 1 &&
      kids[0].nodeType === Node.ELEMENT_NODE &&
      (kids[0] as Element).matches(BLOCK_MEDIA)
    ) {
      p.replaceWith(kids[0]);
    }
  }
  return doc.body.innerHTML;
}

let parser: Marked | null = null;

export function markdownToHtml(md: string): string {
  parser ??= new Marked({ gfm: true, breaks: false }).use({
    extensions: [blockMath, inlineMath, highlight],
  });
  return postProcess(parser.parse(md, { async: false }) as string);
}
