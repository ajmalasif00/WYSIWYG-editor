import type { Node as PMNode } from "@tiptap/pm/model";

/**
 * Find the `occurrence`-th (1-based) match of `text` inside a single textblock.
 * Returns document positions. Called from commands only, never from transaction handlers.
 */
export function findText(
  doc: PMNode,
  text: string,
  occurrence = 1,
): { from: number; to: number } | null {
  if (!text) return null;
  let seen = 0;
  let found: { from: number; to: number } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (!node.isTextblock) return true;
    // Flatten the block, remembering the document position of each character.
    let str = "";
    const at: number[] = [];
    node.forEach((child, offset) => {
      const start = pos + 1 + offset;
      if (child.isText) {
        for (let i = 0; i < child.text!.length; i++) {
          str += child.text![i];
          at.push(start + i);
        }
      } else {
        str += "￼";
        at.push(start);
      }
    });
    let i = str.indexOf(text);
    while (i !== -1) {
      if (++seen === occurrence) {
        found = { from: at[i], to: at[i + text.length - 1] + 1 };
        return false;
      }
      i = str.indexOf(text, i + 1);
    }
    return false;
  });
  return found;
}
