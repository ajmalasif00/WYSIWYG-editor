import { describe, expect, it } from "vitest";
import { executeCommand } from "@/registry";
import { createTestEditor } from "@/editor/testing";
import { findText } from "@/editor/textSearch";
import { captureBase, commitPreview, previewItems, restoreBase, toItems } from "./session";

const html = (e: ReturnType<typeof createTestEditor>) => e.getHTML();

describe("AI targeting commands", () => {
  it("selectText finds the n-th match and can place the caret", async () => {
    const e = createTestEditor("<p>one two one</p><p>three one</p>");
    expect(findText(e.state.doc, "one", 3)).toEqual({ from: 20, to: 23 });
    expect((await executeCommand(e, "selectText", { text: "one", occurrence: 2 })).ok).toBe(true);
    expect(e.state.doc.textBetween(e.state.selection.from, e.state.selection.to)).toBe("one");
    expect(e.state.selection.from).toBe(9);
    await executeCommand(e, "selectText", { text: "two", place: "end" });
    expect(e.state.selection.empty).toBe(true);
    expect(e.state.selection.from).toBe(8);
    expect((await executeCommand(e, "selectText", { text: "missing" })).ok).toBe(false);
    await executeCommand(e, "selectText", { place: "end" });
    expect(e.state.selection.from).toBe(e.state.doc.content.size - 1);
    e.destroy();
  });

  it("insertText replaces the selection, splits paragraphs on blank lines, and deletes with empty text", async () => {
    const e = createTestEditor("<p>hello world</p>");
    await executeCommand(e, "selectText", { text: "world" });
    await executeCommand(e, "insertText", { text: "there" });
    expect(html(e)).toBe("<p>hello there</p>");
    await executeCommand(e, "selectText", { place: "end" });
    await executeCommand(e, "insertText", { text: "\n\nSecond paragraph" });
    expect(e.state.doc.childCount).toBeGreaterThanOrEqual(2);
    expect(e.getText()).toContain("Second paragraph");
    await executeCommand(e, "selectText", { text: "there" });
    await executeCommand(e, "insertText", { text: "" });
    expect(e.state.doc.firstChild!.textContent).toBe("hello ");
    e.destroy();
  });
});

describe("AI review session", () => {
  const calls = [
    { command: "selectText", args: { text: "alpha" } },
    { command: "bold" },
    { command: "selectText", args: { text: "beta" } },
    { command: "italic" },
  ];

  it("previews every call, then a partial selection, through registry commands", async () => {
    const e = createTestEditor("<p>alpha beta</p>");
    const base = captureBase(e);
    let items = await previewItems(e, base, toItems(calls));
    expect(items.every((i) => i.ok)).toBe(true);
    expect(html(e)).toBe("<p><strong>alpha</strong> <em>beta</em></p>");
    expect(items.map((i) => i.label)).toEqual(["Bold · “alpha”", "Italic · “beta”"]);
    items = items.map((i, n) => (n === 0 ? { ...i, keep: false } : i));
    await previewItems(e, base, items);
    expect(html(e)).toBe("<p>alpha <em>beta</em></p>");
    e.destroy();
  });

  it("previews while the editor is read-only to people (as during the takeover)", async () => {
    const e = createTestEditor("<p>alpha beta</p>");
    e.setEditable(false);
    const items = await previewItems(e, captureBase(e), toItems(calls));
    expect(items.every((i) => i.ok)).toBe(true);
    expect(html(e)).toBe("<p><strong>alpha</strong> <em>beta</em></p>");
    expect((await executeCommand(e, "bold")).ok).toBe(false); // surfaces still blocked
    e.destroy();
  });

  it("reports unknown commands and invalid args without stopping the rest", async () => {
    const e = createTestEditor("<p>alpha beta</p>");
    const items = await previewItems(
      e,
      captureBase(e),
      toItems([{ command: "nope" }, { command: "fontSize", args: { size: "big" } }, ...calls]),
    );
    expect(items).toHaveLength(4);
    expect(items[0].ok).toBe(false);
    expect(items[0].error).toMatch(/Unknown command/);
    expect(items[1].ok).toBe(false);
    expect(items.slice(2).every((i) => i.ok)).toBe(true);
    expect(toItems([{ command: "selectText", args: { text: "x" } }])).toEqual([]);
    e.destroy();
  });

  it("reject restores the document and leaves undo history untouched; accept is one undo step", async () => {
    const e = createTestEditor("<p>alpha beta</p>");
    await executeCommand(e, "selectText", { text: "beta" });
    await executeCommand(e, "underline");
    const before = html(e);
    const base = captureBase(e);

    await previewItems(e, base, toItems(calls));
    restoreBase(e, base);
    expect(html(e)).toBe(before);
    e.commands.undo(); // undoes the user's underline, not the preview
    expect(html(e)).toBe("<p>alpha beta</p>");
    e.commands.redo();
    expect(html(e)).toBe(before);

    const base2 = captureBase(e);
    await previewItems(e, base2, toItems(calls));
    const after = html(e);
    commitPreview(e);
    expect(html(e)).toBe(after);
    e.commands.undo();
    expect(html(e)).toBe(before);
    e.destroy();
  });
});
