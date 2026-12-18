import type { Editor } from "@tiptap/core";
import { loadKatex, renderLatex } from "@/editor/extensions/equation";
import { collectHeadings } from "@/editor/extensions/tableOfContents";

/**
 * Standalone HTML for export: the document's own HTML, equations rendered (MathML), the table of
 * contents filled in, and the editor's real content styles with every token resolved to its
 * current value. Re-importing reads the same nodes back (data attributes are kept).
 */

/** The `.cx-content` rules from the page's stylesheets, as text. */
export function collectContentCss(): string {
  if (typeof document === "undefined") return "";
  const out: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // cross-origin sheet
    }
    for (const rule of Array.from(rules)) {
      if (rule.cssText.includes(".cx-content") && !rule.cssText.includes("ProseMirror-")) {
        out.push(rule.cssText);
      }
    }
  }
  return out.join("\n");
}

/** `--compose-*` values used by `css`, resolved against `el` (the live theme). */
export function resolvedTokens(css: string, el: Element): string {
  if (typeof getComputedStyle === "undefined") return "";
  const cs = getComputedStyle(el);
  const names = new Set(css.match(/--compose-[\w-]+/g) ?? []);
  const decls = [...names]
    .map((n) => [n, cs.getPropertyValue(n).trim()] as const)
    .filter(([, v]) => v)
    .map(([n, v]) => `${n}: ${v};`);
  return decls.length ? `:root { ${decls.join(" ")} }` : "";
}

const EXPORT_LAYOUT = `
html { background: var(--compose-bg, #fff); color: var(--compose-fg, #111); }
body { margin: 0; font-family: var(--compose-font, system-ui, sans-serif); }
.cx-content { max-width: 760px; margin: 0 auto; padding: 48px 32px; outline: none; }
@page { margin: 18mm; }
@media print { html { background: none; } .cx-content { padding: 0; max-width: none; } }
`;

export function exportCss(editor: Editor): string {
  const content = collectContentCss();
  return `${resolvedTokens(content + EXPORT_LAYOUT, editor.view.dom)}\n${EXPORT_LAYOUT}\n${content}`;
}

export function documentTitle(editor: Editor): string {
  let title = "";
  editor.state.doc.descendants((n) => {
    if (title) return false;
    if (n.isTextblock && n.textContent.trim()) title = n.textContent.trim();
    return !n.isTextblock;
  });
  return title.slice(0, 120) || "Document";
}

export function fileBase(editor: Editor): string {
  return (
    documentTitle(editor)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "document"
  );
}

/** The document body HTML with rendered equations and a filled table of contents. */
export async function renderedBodyHtml(editor: Editor): Promise<string> {
  const dom = new DOMParser().parseFromString(`<body>${editor.getHTML()}</body>`, "text/html");
  const eqs = Array.from(dom.querySelectorAll<HTMLElement>("[data-equation]"));
  if (eqs.length) {
    try {
      const katex = await loadKatex();
      for (const el of eqs) {
        el.innerHTML = renderLatex(
          katex,
          el.getAttribute("data-latex") ?? "",
          el.tagName === "DIV",
        );
      }
    } catch {
      for (const el of eqs) el.textContent = el.getAttribute("data-latex") ?? "";
    }
  }
  const tocs = dom.querySelectorAll("nav[data-toc]");
  if (tocs.length) {
    const headings = collectHeadings(editor.state.doc);
    for (const nav of Array.from(tocs)) {
      const ol = dom.createElement("ol");
      for (const h of headings) {
        const li = dom.createElement("li");
        li.setAttribute("data-level", String(h.level));
        li.textContent = h.text;
        ol.append(li);
      }
      nav.replaceChildren(ol);
    }
  }
  return dom.body.innerHTML;
}

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export async function documentHtml(editor: Editor): Promise<string> {
  const lang = editor.view.dom.closest("[lang]")?.getAttribute("lang") ?? "en";
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Compose">
<title>${escHtml(documentTitle(editor))}</title>
<style>
${exportCss(editor)}
</style>
</head>
<body>
<article class="cx-content">${await renderedBodyHtml(editor)}</article>
</body>
</html>
`;
}

/** The content to import from an HTML file: the exported article, else the body. */
export function htmlToImport(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const article = doc.querySelector("article.cx-content");
  return (article ?? doc.body).innerHTML;
}
