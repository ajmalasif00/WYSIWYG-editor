import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { composeExtensions } from "./extensions";

/** A headless Compose editor for tests and scripts. */
export function createTestEditor(content: string | object = "<p></p>") {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: composeExtensions(), content });
}

/** Put the caret (or a range) on the first occurrence of `text`. */
export function selectText(editor: Editor, text: string, { collapse = false } = {}) {
  let found: { from: number; to: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found || !node.isText) return !found;
    const i = node.text!.indexOf(text);
    if (i >= 0) found = { from: pos + i, to: pos + i + text.length };
    return false;
  });
  if (!found) throw new Error(`Text not found: ${text}`);
  const { from, to } = found;
  editor.view.dispatch(
    editor.state.tr.setSelection(
      TextSelection.create(editor.state.doc, from, collapse ? from : to),
    ),
  );
  return found;
}

/** Simulate typing through input rules, character by character. */
export function typeText(editor: Editor, text: string) {
  for (const ch of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp("handleTextInput", (f) =>
      f(editor.view, from, to, ch, () => editor.state.tr.insertText(ch, from, to)),
    );
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(ch, from, to));
  }
}

/** Fire a key chord on the editor. Mod is Control in jsdom. */
export function press(
  editor: Editor,
  key: string,
  mods: { mod?: boolean; shift?: boolean; alt?: boolean } = {},
) {
  const event = new KeyboardEvent("keydown", {
    key,
    ctrlKey: !!mods.mod,
    shiftKey: !!mods.shift,
    altKey: !!mods.alt,
    bubbles: true,
    cancelable: true,
  });
  return editor.view.someProp("handleKeyDown", (f) => f(editor.view, event)) ?? false;
}
