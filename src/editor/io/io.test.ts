import type { Editor, JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { executeCommand } from "@/registry";
import { BULLET_STYLES, LINE_SPACINGS } from "@/editor/palette";
import { createTestEditor } from "@/editor/testing";
import { documentHtml, htmlToImport } from "./html";
import { toMarkdown } from "./markdown";
import { markdownToHtml } from "./markdownParse";

/** One of everything: the playground's kinds of content plus every Insert command. */
const BASE_HTML = `
<h1>Round trip</h1>
<p>Text can be <strong>bold</strong>, <em>italic</em>, <u>underlined</u>, <s>struck</s>, <code>co\`de</code>, <kbd>Ctrl</kbd>, H<sub>2</sub>O, E = mc<sup>2</sup>, <span data-text-color="blue">coloured</span>, <mark data-color="yellow">highlighted</mark>, <mark data-color="green">green</mark>, <a href="https://example.com/a_(b)">linked</a>, <strong><em>both</em></strong> and specials * _ [x] $5 a|b ==no== \\ done.</p>
<p>Line one<br>line two</p>
<h2>Lists</h2>
<ul><li><p>Bulleted</p><ul><li><p>nested</p></li></ul></li><li><p>second</p></li></ul>
<ol start="3"><li><p>three</p></li><li><p>four</p></li></ol>
<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>done</p></li><li data-type="taskItem" data-checked="false"><p>todo</p></li></ul>
<h3>Blocks</h3>
<blockquote><p>Quoted</p><p># not a heading</p></blockquote>
<pre><code class="language-ts">const a = 1;

const b = "\`\`\`";</code></pre>
<div data-callout data-variant="warning"><div class="cx-callout-body"><p>Careful <strong>now</strong></p></div></div>
<div data-callout data-variant="info" data-icon="🚀"><div class="cx-callout-body"><p>Custom icon</p></div></div>
<div data-columns><div data-column><p>Left</p><pre><code>x

y</code></pre></div><div data-column><p>Right</p></div></div>
<table><tbody><tr><th><p>A</p></th><th><p>B | C</p></th></tr><tr><td><p>1</p></td><td><p><strong>2</strong></p></td></tr></tbody></table>
<table><tbody><tr><td colspan="2"><p>merged</p></td></tr><tr><td><p>x</p></td><td><p>y</p></td></tr></tbody></table>
<p>Meet on <time data-date datetime="2026-12-18">18 Dec 2026</time>, solve <span data-equation data-latex="a^2 + b^2 = c^2"></span>.</p>
<hr>
<p></p>
`;

async function buildRich(): Promise<Editor> {
  const e = createTestEditor(BASE_HTML);
  const run = async (id: string, args?: unknown) => {
    const res = await executeCommand(e, id, args);
    if (!res.ok) throw new Error(`${id}: ${res.error}`);
  };
  const atEnd = () => run("selectText", { place: "end" });
  const para = async (text: string) => {
    await atEnd();
    await run("insertText", { text: `\n\n${text}` });
  };

  await para("Centred");
  e.chain().setTextAlign("center").run();
  await para("Indented");
  await run("indent");
  await para("Spaced");
  await run("lineSpacing", { value: LINE_SPACINGS[LINE_SPACINGS.length - 1] });
  await para("Styled list");
  await run("bulletList");
  await run("listStyle", { style: BULLET_STYLES[BULLET_STYLES.length - 1] });
  await para("Toggle title");
  await run("toggleList");
  for (const [id, args] of [
    ["image", { src: "https://example.com/a.png", alt: "A picture" }],
    ["video", { src: "https://example.com/v.mp4", title: "Clip" }],
    ["audio", { src: "https://example.com/a.mp3", title: "Song" }],
    [
      "file",
      { src: "https://example.com/f.pdf", name: "report.pdf", size: 2048, mime: "application/pdf" },
    ],
    ["embed", { src: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", title: "A video" }],
    ["blockEquation", { latex: "\\int_0^1 x\\,dx\n= \\tfrac12" }],
    ["tableOfContents", undefined],
    ["divider", undefined],
  ] as const) {
    await atEnd();
    await run(id, args);
  }
  await para("Wide image follows");
  await run("image", { src: "https://example.com/b.png", alt: "Wide" });
  await run("mediaAlign", { align: "left" });
  return e;
}

/** Drop the trailing empty paragraph the editor keeps; it is not content. */
const content = (j: JSONContent): JSONContent[] => {
  const c = [...(j.content ?? [])];
  while (c.length && c.at(-1)!.type === "paragraph" && !c.at(-1)!.content) c.pop();
  return c;
};

describe("Import and export round trips (Step 11)", () => {
  it("HTML: export then import gives the same document", async () => {
    const a = await buildRich();
    const html = await documentHtml(a);
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain("<title>Round trip</title>");
    const b = createTestEditor("");
    b.commands.setContent(htmlToImport(html));
    expect(content(b.getJSON())).toEqual(content(a.getJSON()));
  });

  it("Markdown: export then import gives the same document", async () => {
    const a = await buildRich();
    const md = toMarkdown(a.state.doc, a.schema);
    const b = createTestEditor("");
    b.commands.setContent(markdownToHtml(md));
    expect(content(b.getJSON())).toEqual(content(a.getJSON()));
  });

  it("Markdown export is plain Markdown wherever Markdown can say it", async () => {
    const a = await buildRich();
    const md = toMarkdown(a.state.doc, a.schema);
    for (const expected of [
      "# Round trip",
      "**bold**",
      "*italic*",
      "~~struck~~",
      "``co`de``",
      "==highlighted==",
      "[linked](https://example.com/a_\\(b\\))",
      "***both***",
      "\\* \\_ \\[x\\] \\$5 a\\|b =\\=no=\\= \\\\ done.",
      "Line one\\\nline two",
      "- Bulleted\n  - nested\n- second",
      "3. three\n4. four",
      "- [x] done\n- [ ] todo",
      "> Quoted\n>\n> \\# not a heading",
      '```ts\nconst a = 1;\n\nconst b = "```";\n```',
      "> [!WARNING]\n> Careful **now**",
      "| A | B \\| C |\n| --- | --- |\n| 1 | **2** |",
      "$a^2 + b^2 = c^2$",
      "$$\n\\int_0^1 x\\,dx\n= \\tfrac12\n$$",
      "![A picture](https://example.com/a.png)",
      "---",
    ]) {
      expect(md).toContain(expected);
    }
    // Only what Markdown cannot express falls back to HTML.
    expect(md).toMatch(/<div [^>]*data-icon="🚀"[^>]*data-callout/);
    expect(md).toContain("<table");
    expect(md).toMatch(/<p[^>]*text-align: center/);
  });

  it("imports ordinary Markdown from elsewhere", () => {
    const e = createTestEditor("");
    e.commands.setContent(
      markdownToHtml(
        [
          "Title",
          "=====",
          "",
          "Some *emphasis*, __strong__, `code` and a <https://auto.link>.",
          "",
          "* a",
          "* b",
          "",
          "> [!TIP]",
          "> Use alerts.",
          "",
          "1) first",
          "",
          "    indented code",
          "",
          "<script>alert(1)</script>",
          "",
          "<img src=x onerror=alert(1)>",
        ].join("\n"),
      ),
    );
    const html = e.getHTML();
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<em>emphasis</em>");
    expect(html).toContain("<strong>strong</strong>");
    expect(html).toContain('href="https://auto.link"');
    expect(html).toContain('data-variant="success"');
    expect(html).toContain("<ol");
    expect(html).toContain("indented code");
    expect(html).not.toContain("script");
    expect(html).not.toContain("onerror");
  });
});

describe("Import is its own undo step", () => {
  it("does not merge with an edit made just before, or typing just after", async () => {
    const { importHtml } = await import("./index");
    const e = createTestEditor("<p>original</p>");
    e.chain().setContent("<p>replaced</p>").run(); // within prosemirror-history's 500 ms window
    importHtml(e, "<p>imported</p>");
    e.chain()
      .insertContentAt(e.state.doc.content.size - 1, "!")
      .run();
    expect(e.getText()).toBe("imported!");
    e.commands.undo();
    expect(e.getText()).toBe("imported");
    e.commands.undo();
    expect(e.getText()).toBe("replaced");
    e.destroy();
  });
});
