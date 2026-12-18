import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { createTestEditor, selectText } from "@/editor/testing";
import {
  ALL_COMMANDS,
  aiTools,
  commandsFor,
  executeCommand,
  formatShortcut,
  getCommand,
  insertMenu,
  INSERT_GROUPS,
} from "./index";

const parity = readFileSync(join(process.cwd(), "docs/parity.md"), "utf8");
const parityRows = [...parity.matchAll(/^\| `([A-Za-z0-9]+)` \| ([^|]+?) \|/gm)].map((m) => ({
  id: m[1],
  name: m[2],
}));

describe("registry and parity", () => {
  it("parity.md lists functions", () => {
    expect(parityRows.length).toBeGreaterThan(60);
  });

  it("every parity function has exactly one registry entry with the same name", () => {
    for (const { id, name } of parityRows) {
      const matches = ALL_COMMANDS.filter((c) => c.id === id);
      expect(matches, id).toHaveLength(1);
      expect(matches[0].label, id).toBe(name);
    }
  });

  it("the registry has nothing parity.md does not list", () => {
    const ids = new Set(parityRows.map((r) => r.id));
    expect(ALL_COMMANDS.filter((c) => !ids.has(c.id)).map((c) => c.id)).toEqual([]);
  });

  it("ids and names are unique", () => {
    const ids = ALL_COMMANDS.map((c) => c.id);
    const labels = ALL_COMMANDS.map((c) => c.label);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("only B, I, U, S, undo and redo are icon-only", () => {
    expect(
      ALL_COMMANDS.filter((c) => c.iconOnly)
        .map((c) => c.id)
        .sort(),
    ).toEqual(["bold", "italic", "redo", "strike", "underline", "undo"].sort());
  });

  it("every command has an icon and a description", () => {
    for (const c of ALL_COMMANDS) {
      expect(c.icon, c.id).toBeTruthy();
      expect(c.description.length, c.id).toBeGreaterThan(10);
    }
  });

  it("the / menu and Insert menu share one grouped list in DESIGN.md order", () => {
    const groups = insertMenu().map((g) => g.group);
    expect(groups).toEqual([...INSERT_GROUPS]);
    for (const c of commandsFor("slash")) expect(c.insertGroup, c.id).toBeTruthy();
  });

  it("selection bar has the DESIGN.md set", () => {
    expect(commandsFor("selection").map((c) => c.id)).toEqual([
      "paragraph",
      "heading1",
      "heading2",
      "heading3",
      "bold",
      "italic",
      "underline",
      "strike",
      "textColor",
      "highlight",
      "link",
      "inlineCode",
    ]);
  });

  it("table bar reaches every table command", () => {
    const tableIds = ALL_COMMANDS.filter((c) => c.category === "table").map((c) => c.id);
    expect(commandsFor("table").map((c) => c.id)).toEqual(tableIds);
    expect(tableIds).toHaveLength(12);
  });

  it("formats shortcuts per platform", () => {
    expect(formatShortcut("Mod-Shift-B", true)).toBe("⌘⇧B");
    expect(formatShortcut("Mod-Shift-B", false)).toBe("Ctrl+Shift+B");
    expect(formatShortcut("Mod-\\", false)).toBe("Ctrl+\\");
    expect(formatShortcut("Mod-Shift-ArrowUp", true)).toBe("⌘⇧↑");
  });
});

describe("AI interface", () => {
  it("exposes every AI-callable command as a tool with an object schema", () => {
    const tools = aiTools();
    expect(tools.length).toBe(ALL_COMMANDS.filter((c) => c.ai !== false).length);
    for (const t of tools) {
      expect(t.input_schema.type).toBe("object");
      expect(() => JSON.stringify(t)).not.toThrow();
    }
    expect(tools.find((t) => t.name === "textColor")!.input_schema).toMatchObject({
      properties: {
        color: {
          anyOf: [{ type: "string", enum: expect.arrayContaining(["red"]) }, { type: "null" }],
        },
      },
      required: ["color"],
    });
    expect(tools.some((t) => t.name === "exportHtml")).toBe(false);
  });

  let editor: Editor;
  afterEach(() => editor?.destroy());

  it("validates arguments before running", async () => {
    editor = createTestEditor("<p>hello</p>");
    selectText(editor, "hello");
    expect(await executeCommand(editor, "nope")).toMatchObject({ ok: false });
    expect(await executeCommand(editor, "textColor", { color: "chartreuse" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("expected one of"),
    });
    expect(await executeCommand(editor, "textColor", {})).toMatchObject({ ok: false });
    expect(await executeCommand(editor, "bold", { extra: 1 })).toMatchObject({ ok: false });
    expect(await executeCommand(editor, "link", { href: "javascript:alert(1)" })).toMatchObject({
      ok: false,
    });
    expect(await executeCommand(editor, "textColor", { color: "red" })).toEqual({ ok: true });
    expect(editor.getHTML()).toContain('data-text-color="red"');
  });

  it("refuses commands that are not available in context", async () => {
    editor = createTestEditor("<p>hello</p>");
    expect(await executeCommand(editor, "deleteRow")).toMatchObject({
      ok: false,
      error: expect.stringContaining("not available"),
    });
  });
});

/** Sample args and a document context in which each command must succeed. */
const SAMPLES: Record<
  string,
  { args?: unknown; html?: string; select?: string | "node" | "cell" }
> = {
  fontSize: { args: { size: 24 } },
  textColor: { args: { color: "blue" } },
  highlight: { args: { color: "yellow" } },
  link: { args: { href: "https://example.com" } },
  listStyle: { html: "<ul><li><p>hello world</p></li></ul>", args: { style: "square" } },
  lineSpacing: { args: { value: "1.5" } },
  outdent: { html: '<p data-indent="2">hello world</p>' },
  image: { args: { src: "https://example.com/a.png", alt: "A" } },
  video: { args: { src: "https://example.com/a.mp4" } },
  audio: { args: { src: "https://example.com/a.mp3" } },
  file: { args: { src: "https://example.com/a.pdf", name: "a.pdf" } },
  embed: { args: { src: "https://youtu.be/xyz" } },
  table: { args: { rows: 2, cols: 2 } },
  columns: { args: { count: 3 } },
  blockEquation: { args: { latex: "x^2" } },
  inlineEquation: { args: { latex: "x^2" } },
  emoji: { args: { emoji: "🎉" } },
  date: { args: { date: "2026-12-18" } },
  moveBlockUp: { html: "<p>first</p><p>hello world</p>" },
  moveBlockDown: { html: "<p>hello world</p><p>last</p>" },
  calloutStyle: {
    html: '<div data-callout data-variant="info"><div class="cx-callout-body"><p>hello world</p></div></div>',
    args: { variant: "danger" },
  },
  columnCount: {
    html: "<div data-columns><div data-column><p>hello world</p></div><div data-column><p>b</p></div></div>",
    args: { count: 3 },
  },
  mediaAlign: {
    html: '<img src="https://example.com/a.png"><p>hello world</p>',
    select: "node",
    args: { align: "left" },
  },
  mergeCells: { select: "cell" },
  splitCell: { select: "cell" },
  undo: { args: undefined },
};
const TABLE_HTML =
  "<table><tbody><tr><th><p>hello world</p></th><th><p>b</p></th></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table>";

describe("every command runs in context", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  const runnable = ALL_COMMANDS.filter(
    (c) => c.category !== "document" || c.id === "undo" || c.id === "redo",
  );

  it.each(runnable.map((c) => [c.id]))("%s", async (id) => {
    const c = getCommand(id);
    const sample = SAMPLES[id] ?? {};
    const html = sample.html ?? (c.category === "table" ? TABLE_HTML : "<p>hello world</p>");
    editor = createTestEditor(html);
    if (sample.select === "node") {
      editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    } else {
      selectText(editor, id === "outdent" || c.category === "table" ? "hello" : "world");
    }
    if (id === "undo") editor.commands.toggleBold();
    if (id === "redo") {
      editor.commands.toggleBold();
      editor.commands.undo();
    }
    if (sample.select === "cell") {
      const cells: number[] = [];
      editor.state.doc.descendants((n, p) => {
        if (n.type.name === "tableHeader" || n.type.name === "tableCell") cells.push(p);
      });
      editor.commands.setCellSelection({ anchorCell: cells[0], headCell: cells[1] });
      if (id === "splitCell")
        expect(await executeCommand(editor, "mergeCells")).toEqual({ ok: true });
    }
    const result = await executeCommand(editor, id, sample.args);
    expect(result, `${id}: ${JSON.stringify(result)}`).toEqual({ ok: true });
  });
});
