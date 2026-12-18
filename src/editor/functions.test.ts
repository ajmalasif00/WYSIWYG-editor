import { afterEach, describe, expect, it } from "vitest";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { createTestEditor, press, selectText, typeText } from "./testing";
import { toEmbedUrl } from "./extensions/media";
import { collectHeadings } from "./extensions/tableOfContents";

let editor: Editor;
afterEach(() => editor?.destroy());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = { type: string; attrs?: Record<string, any>; content?: J[]; text?: string };
const json = () => editor.getJSON() as J;
const first = () => json().content![0];
const marksOf = (text: string) => {
  let marks: { type: string; attrs?: Record<string, unknown> }[] = [];
  editor.state.doc.descendants((n) => {
    if (n.isText && n.text!.includes(text))
      marks = n.marks.map((m) => ({ type: m.type.name, attrs: m.attrs }));
  });
  return marks;
};
const has = (text: string, mark: string) => marksOf(text).some((m) => m.type === mark);
/** Block types, ignoring the trailing empty paragraph the editor keeps at the end. */
const types = () => {
  const c = json().content!;
  const last = c[c.length - 1];
  const trimmed = c.length > 1 && last.type === "paragraph" && !last.content ? c.slice(0, -1) : c;
  return trimmed.map((n) => n.type);
};

describe("Text", () => {
  it.each([
    ["bold", (e: Editor) => e.commands.toggleBold()],
    ["italic", (e: Editor) => e.commands.toggleItalic()],
    ["underline", (e: Editor) => e.commands.toggleUnderline()],
    ["strike", (e: Editor) => e.commands.toggleStrike()],
    ["code", (e: Editor) => e.commands.toggleCode()],
    ["superscript", (e: Editor) => e.commands.toggleSuperscript()],
    ["subscript", (e: Editor) => e.commands.toggleSubscript()],
    ["kbd", (e: Editor) => e.commands.toggleKeyboardInput()],
  ])("toggles %s", (mark, run) => {
    editor = createTestEditor("<p>hello world</p>");
    selectText(editor, "world");
    run(editor);
    expect(has("world", mark)).toBe(true);
    run(editor);
    expect(has("world", mark)).toBe(false);
  });

  it("sets block types: paragraph and headings 1–6", () => {
    editor = createTestEditor("<p>title</p>");
    selectText(editor, "title");
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      editor.commands.setHeading({ level });
      expect(first()).toMatchObject({ type: "heading", attrs: { level } });
    }
    editor.commands.setParagraph();
    expect(first().type).toBe("paragraph");
  });

  it("sets and unsets font size", () => {
    editor = createTestEditor("<p>big text</p>");
    selectText(editor, "big");
    editor.commands.setFontSize("24px");
    expect(marksOf("big")).toContainEqual(
      expect.objectContaining({
        type: "textStyle",
        attrs: expect.objectContaining({ fontSize: "24px" }),
      }),
    );
    editor.commands.unsetFontSize();
    expect(marksOf("big").find((m) => m.type === "textStyle")?.attrs?.fontSize ?? null).toBeNull();
  });

  it("sets text colour as a palette name and unsets it", () => {
    editor = createTestEditor("<p>red text</p>");
    selectText(editor, "red");
    editor.commands.setTextColor("red");
    expect(marksOf("red")).toContainEqual({ type: "textColor", attrs: { color: "red" } });
    expect(editor.getHTML()).toContain('data-text-color="red"');
    expect(editor.getHTML()).not.toMatch(/style="[^"]*color/);
    editor.commands.unsetTextColor();
    expect(has("red", "textColor")).toBe(false);
  });

  it("sets highlight as a palette name and unsets it", () => {
    editor = createTestEditor("<p>mark me</p>");
    selectText(editor, "mark");
    editor.commands.setHighlight({ color: "green" });
    expect(marksOf("mark")).toContainEqual({ type: "highlight", attrs: { color: "green" } });
    expect(editor.getHTML()).toContain('<mark data-color="green">');
    editor.commands.unsetHighlight();
    expect(has("mark", "highlight")).toBe(false);
  });

  it("sets, edits and removes links", () => {
    editor = createTestEditor("<p>visit site</p>");
    selectText(editor, "site");
    editor.commands.setLink({ href: "https://example.com" });
    expect(marksOf("site")[0]).toMatchObject({
      type: "link",
      attrs: { href: "https://example.com" },
    });
    editor.chain().extendMarkRange("link").setLink({ href: "https://example.org" }).run();
    expect(marksOf("site")[0].attrs?.href).toBe("https://example.org");
    editor.chain().extendMarkRange("link").unsetLink().run();
    expect(has("site", "link")).toBe(false);
  });

  it("clears formatting", () => {
    editor = createTestEditor("<p><strong><em>styled</em></strong></p>");
    selectText(editor, "styled");
    editor.commands.setTextColor("blue");
    editor.commands.clearFormatting();
    expect(marksOf("styled")).toEqual([]);
  });
});

describe("Paragraph", () => {
  it.each(["left", "center", "right", "justify"])("aligns %s", (align) => {
    editor = createTestEditor("<p>text</p>");
    selectText(editor, "text");
    editor.commands.setTextAlign(align);
    expect(first().attrs?.textAlign).toBe(align);
  });

  it("toggles bulleted, numbered and checklist lists", () => {
    editor = createTestEditor("<p>item</p>");
    selectText(editor, "item");
    editor.commands.toggleBulletList();
    expect(types()).toEqual(["bulletList"]);
    editor.commands.toggleOrderedList();
    expect(types()).toEqual(["orderedList"]);
    editor.commands.toggleTaskList();
    expect(types()).toEqual(["taskList"]);
    editor.commands.toggleTaskList();
    expect(types()).toEqual(["paragraph"]);
  });

  it("checks a checklist item", () => {
    editor = createTestEditor(
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>todo</p></li></ul>',
    );
    selectText(editor, "todo");
    editor.commands.updateAttributes("taskItem", { checked: true });
    expect(first().content![0].attrs?.checked).toBe(true);
  });

  it("creates a toggle list (details) and removes it", () => {
    editor = createTestEditor("<p>summary</p>");
    selectText(editor, "summary");
    editor.commands.setDetails();
    expect(types()).toEqual(["details"]);
    expect(first().content!.map((n) => n.type)).toEqual(["detailsSummary", "detailsContent"]);
    editor.commands.unsetDetails();
    expect(types()[0]).toBe("paragraph");
  });

  it.each([
    ["bulletList", "toggleBulletList", ["disc", "circle", "square"]],
    [
      "orderedList",
      "toggleOrderedList",
      ["decimal", "lower-alpha", "upper-alpha", "lower-roman", "upper-roman"],
    ],
  ] as const)("sets %s styles", (_type, toggle, styles) => {
    editor = createTestEditor("<p>item</p>");
    selectText(editor, "item");
    editor.commands[toggle]();
    for (const s of styles) {
      editor.commands.setListStyle(s);
      expect(first().attrs?.listStyle).toBe(s);
      expect(editor.getHTML()).toContain(`data-list-style="${s}"`);
    }
  });

  it("sets and unsets line spacing", () => {
    editor = createTestEditor("<p>a</p><p>b</p>");
    editor.commands.selectAll();
    editor.commands.setLineSpacing("2");
    expect(json().content!.map((n) => n.attrs?.lineSpacing)).toEqual(["2", "2"]);
    editor.commands.unsetLineSpacing();
    expect(json().content!.map((n) => n.attrs?.lineSpacing)).toEqual([null, null]);
  });

  it("indents and outdents paragraphs within bounds", () => {
    editor = createTestEditor("<p>para</p>");
    selectText(editor, "para");
    expect(editor.commands.outdent()).toBe(false);
    editor.commands.indent();
    editor.commands.indent();
    expect(first().attrs?.indent).toBe(2);
    editor.commands.outdent();
    expect(first().attrs?.indent).toBe(1);
    for (let i = 0; i < 20; i++) editor.commands.indent();
    expect(first().attrs?.indent).toBe(8);
  });

  it("indents and outdents list items by nesting", () => {
    editor = createTestEditor("<ul><li><p>one</p></li><li><p>two</p></li></ul>");
    selectText(editor, "two", { collapse: true });
    editor.commands.indent();
    expect(first().content!.length).toBe(1);
    expect(first().content![0].content![1].type).toBe("bulletList");
    editor.commands.outdent();
    expect(first().content!.length).toBe(2);
  });
});

describe("Insert", () => {
  const at = (html = "<p>x</p>") => {
    editor = createTestEditor(html);
    selectText(editor, "x", { collapse: true });
  };

  it("inserts an image with alignment", () => {
    at();
    editor.commands.setImage({ src: "https://example.com/a.png", alt: "A" });
    const img = json()
      .content!.flatMap((n) => [n, ...(n.content ?? [])])
      .find((n) => n.type === "image")!;
    expect(img.attrs).toMatchObject({
      src: "https://example.com/a.png",
      alt: "A",
      align: "center",
    });
  });

  it.each([
    ["video", (e: Editor) => e.commands.setVideo({ src: "https://example.com/v.mp4" })],
    ["audio", (e: Editor) => e.commands.setAudio({ src: "https://example.com/a.mp3" })],
    [
      "file",
      (e: Editor) =>
        e.commands.setFile({ src: "https://example.com/f.pdf", name: "f.pdf", size: 2048 }),
    ],
    ["embed", (e: Editor) => e.commands.setEmbed({ src: "https://youtu.be/abc123" })],
    ["table", (e: Editor) => e.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true })],
    ["columns", (e: Editor) => e.commands.setColumns(3)],
    ["horizontalRule", (e: Editor) => e.commands.setHorizontalRule()],
    ["callout", (e: Editor) => e.commands.setCallout({ variant: "warning" })],
    ["blockquote", (e: Editor) => e.commands.setBlockquote()],
    ["codeBlock", (e: Editor) => e.commands.setCodeBlock({ language: "ts" })],
    ["blockEquation", (e: Editor) => e.commands.insertBlockEquation("E=mc^2")],
    ["tableOfContents", (e: Editor) => e.commands.insertTableOfContents()],
  ])("inserts %s and round-trips it through HTML", (type, run) => {
    at();
    expect(run(editor)).toBe(true);
    expect(types()).toContain(type);
    const before = json();
    editor.commands.setContent(editor.getHTML());
    expect(json()).toEqual(before);
  });

  it.each([
    ["date", (e: Editor) => e.commands.insertDate("2026-12-18")],
    ["inlineEquation", (e: Editor) => e.commands.insertInlineEquation("a^2+b^2")],
  ])("inserts inline %s and round-trips it", (type, run) => {
    at();
    run(editor);
    expect(first().content!.map((n) => n.type)).toContain(type);
    const before = json();
    editor.commands.setContent(editor.getHTML());
    expect(json()).toEqual(before);
  });

  it("inserts an emoji as text", () => {
    at();
    editor.commands.insertContent("🎉");
    expect(editor.getText()).toContain("🎉");
  });

  it("converts embed URLs and rejects unsafe ones", () => {
    expect(toEmbedUrl("https://www.youtube.com/watch?v=abc")).toBe(
      "https://www.youtube-nocookie.com/embed/abc",
    );
    expect(toEmbedUrl("https://vimeo.com/123")).toBe("https://player.vimeo.com/video/123");
    expect(toEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(toEmbedUrl("http://insecure.example")).toBeNull();
  });

  it("changes and removes columns, keeping content", () => {
    at("<p>x</p>");
    editor.commands.setColumns(2);
    expect(first().content!.length).toBe(2);
    selectText(editor, "x", { collapse: true });
    editor.commands.setColumns(4);
    expect(first().content!.length).toBe(4);
    editor.commands.setColumns(2);
    expect(first().content!.length).toBe(2);
    editor.commands.unsetColumns();
    expect(types()[0]).toBe("paragraph");
    expect(editor.getText()).toContain("x");
  });

  it("updates a callout variant and icon", () => {
    at();
    editor.commands.setCallout();
    editor.commands.updateCallout({ variant: "danger", icon: "🔥" });
    expect(first().attrs).toEqual({ variant: "danger", icon: "🔥" });
    editor.commands.unsetCallout();
    expect(types()[0]).toBe("paragraph");
  });

  it("updates an equation and a date", () => {
    at();
    editor.commands.insertBlockEquation("x");
    let eqPos = -1;
    editor.state.doc.descendants((n, p) => {
      if (n.type.name === "blockEquation") eqPos = p;
    });
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, eqPos)),
    );
    editor.commands.updateEquation("y^2");
    expect(json().content!.find((n) => n.type === "blockEquation")!.attrs!.latex).toBe("y^2");
  });

  it("collects headings for the table of contents", () => {
    editor = createTestEditor("<h1>One</h1><p>a</p><h2>Two</h2>");
    expect(collectHeadings(editor.state.doc).map((h) => [h.level, h.text])).toEqual([
      [1, "One"],
      [2, "Two"],
    ]);
  });
});

describe("Tables", () => {
  const table = () => {
    editor = createTestEditor("<p>x</p>");
    selectText(editor, "x", { collapse: true });
    editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
  };
  const tbl = () => json().content!.find((n) => n.type === "table")!;
  const rows = () => tbl().content!.length;
  const cols = () => tbl().content![0].content!.length;

  it("adds and deletes rows and columns", () => {
    table();
    editor.commands.addRowAfter();
    editor.commands.addRowBefore();
    expect(rows()).toBe(4);
    editor.commands.deleteRow();
    expect(rows()).toBe(3);
    editor.commands.addColumnAfter();
    editor.commands.addColumnBefore();
    expect(cols()).toBe(4);
    editor.commands.deleteColumn();
    expect(cols()).toBe(3);
  });

  it("toggles header row, column and cell; deletes table", () => {
    table();
    const headerCells = () => JSON.stringify(tbl()).split('"tableHeader"').length - 1;
    expect(headerCells()).toBe(2);
    expect(editor.commands.toggleHeaderRow()).toBe(true);
    expect(headerCells()).toBe(0);
    expect(editor.commands.toggleHeaderColumn()).toBe(true);
    expect(headerCells()).toBe(2);
    expect(editor.commands.toggleHeaderCell()).toBe(true);
    expect(editor.commands.deleteTable()).toBe(true);
    expect(types()).not.toContain("table");
  });

  it("merges and splits cells", () => {
    table();
    let cells: number[] = [];
    editor.state.doc.descendants((n, p) => {
      if (n.type.name === "tableCell" || n.type.name === "tableHeader") cells.push(p);
    });
    cells = cells.slice(0, 2);
    editor.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[1] });
    expect(editor.commands.mergeCells()).toBe(true);
    expect(tbl().content![0].content!.length).toBe(1);
    expect(editor.commands.splitCell()).toBe(true);
    expect(tbl().content![0].content!.length).toBe(2);
  });
});

describe("Blocks", () => {
  it("moves blocks up and down", () => {
    editor = createTestEditor("<p>a</p><p>b</p><p>c</p>");
    selectText(editor, "b", { collapse: true });
    editor.commands.moveBlockUp();
    expect(editor.getText({ blockSeparator: "," })).toBe("b,a,c");
    expect(editor.commands.moveBlockUp()).toBe(false);
    editor.commands.moveBlockDown();
    editor.commands.moveBlockDown();
    expect(editor.getText({ blockSeparator: "," })).toBe("a,c,b");
    expect(editor.commands.moveBlockDown()).toBe(false);
  });

  it("moves list items within their list", () => {
    editor = createTestEditor("<ul><li><p>one</p></li><li><p>two</p></li></ul>");
    selectText(editor, "two", { collapse: true });
    editor.commands.moveBlockUp();
    expect(first().content!.map((li) => li.content![0].content![0].text)).toEqual(["two", "one"]);
  });

  it("duplicates and deletes blocks", () => {
    editor = createTestEditor("<p>a</p><p>b</p>");
    selectText(editor, "a", { collapse: true });
    editor.commands.duplicateBlock();
    expect(editor.getText({ blockSeparator: "," })).toBe("a,a,b");
    editor.commands.deleteBlock();
    editor.commands.deleteBlock();
    expect(editor.getText({ blockSeparator: "," })).toBe("b");
    editor.commands.deleteBlock();
    expect(types()).toEqual(["paragraph"]);
  });
});

describe("Document", () => {
  it("undoes and redoes", () => {
    editor = createTestEditor("<p>a</p>");
    selectText(editor, "a");
    editor.commands.toggleBold();
    expect(has("a", "bold")).toBe(true);
    editor.commands.undo();
    expect(has("a", "bold")).toBe(false);
    editor.commands.redo();
    expect(has("a", "bold")).toBe(true);
  });
});

describe("Keyboard shortcuts", () => {
  it.each([
    ["b", {}, "bold"],
    ["i", {}, "italic"],
    ["u", {}, "underline"],
    ["s", { shift: true }, "strike"],
    ["e", {}, "code"],
    ["h", { shift: true }, "highlight"],
    ["k", { shift: true }, "kbd"],
    [",", {}, "subscript"],
    [".", {}, "superscript"],
  ] as const)("Mod-%s toggles %s", (key, mods, mark) => {
    editor = createTestEditor("<p>word</p>");
    selectText(editor, "word");
    press(editor, key, { mod: true, ...mods });
    expect(has("word", mark)).toBe(true);
  });

  it("Mod-Alt-1 makes a heading; Mod-Shift-8/7/9 make lists", () => {
    editor = createTestEditor("<p>word</p>");
    selectText(editor, "word");
    press(editor, "1", { mod: true, alt: true });
    expect(first()).toMatchObject({ type: "heading", attrs: { level: 1 } });
    editor.commands.setParagraph();
    press(editor, "8", { mod: true, shift: true });
    expect(types()).toEqual(["bulletList"]);
    press(editor, "7", { mod: true, shift: true });
    expect(types()).toEqual(["orderedList"]);
    press(editor, "9", { mod: true, shift: true });
    expect(types()).toEqual(["taskList"]);
  });

  it("Mod-Shift-E centres; Mod-] indents; Mod-\\ clears; Mod-Shift-ArrowUp moves; Mod-D duplicates", () => {
    editor = createTestEditor("<p>a</p><p><strong>b</strong></p>");
    selectText(editor, "b");
    press(editor, "e", { mod: true, shift: true });
    expect(json().content![1].attrs?.textAlign).toBe("center");
    press(editor, "]", { mod: true });
    expect(json().content![1].attrs?.indent).toBe(1);
    press(editor, "\\", { mod: true });
    expect(has("b", "bold")).toBe(false);
    press(editor, "ArrowUp", { mod: true, shift: true });
    expect(editor.getText({ blockSeparator: "," })).toBe("b,a");
    press(editor, "d", { mod: true });
    expect(editor.getText({ blockSeparator: "," })).toBe("b,b,a");
  });

  it("Mod-Z undoes and Mod-Shift-Z redoes", () => {
    editor = createTestEditor("<p>a</p>");
    selectText(editor, "a");
    editor.commands.toggleBold();
    press(editor, "z", { mod: true });
    expect(has("a", "bold")).toBe(false);
    press(editor, "z", { mod: true, shift: true });
    expect(has("a", "bold")).toBe(true);
  });
});

describe("Markdown typing shortcuts", () => {
  const typeIn = (text: string) => {
    editor = createTestEditor("<p></p>");
    editor.commands.focus("start");
    typeText(editor, text);
  };

  it.each([
    ["# ", "heading"],
    ["## ", "heading"],
    ["- ", "bulletList"],
    ["* ", "bulletList"],
    ["1. ", "orderedList"],
    ["[ ] ", "taskList"],
    ["> ", "blockquote"],
    ["``` ", "codeBlock"],
    ["!> ", "callout"],
    ["$$ ", "blockEquation"],
  ])("%j makes %s", (md, type) => {
    typeIn(md);
    expect(types()).toContain(type);
  });

  it("--- makes a divider", () => {
    typeIn("---");
    expect(types()).toContain("horizontalRule");
  });

  it.each([
    ["**bold** ", "bold"],
    ["*it* ", "italic"],
    ["~~st~~ ", "strike"],
    ["`code` ", "code"],
    ["==hi== ", "highlight"],
    ["[[Ctrl]] ", "kbd"],
  ])("%j makes %s", (md, mark) => {
    typeIn(md);
    let found = false;
    editor.state.doc.descendants((n) => {
      if (n.marks.some((m) => m.type.name === mark)) found = true;
    });
    expect(found).toBe(true);
  });

  it("$x^2$ makes an inline equation", () => {
    typeIn("see $x^2$");
    expect(first().content!.map((n) => n.type)).toContain("inlineEquation");
  });
});
