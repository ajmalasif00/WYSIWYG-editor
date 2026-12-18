import { TextSelection } from "@tiptap/pm/state";
import { PenLine, TextCursorInput } from "lucide-react";
import { findText } from "@/editor/textSearch";
import { s } from "./schema";
import { defineCommand, type AnyCommand } from "./types";

/**
 * Targeting and writing for the AI. They sit on no surface (people select and type directly),
 * but the AI needs them to aim the other commands and to write text. Defined once, like every
 * other function.
 */
export const aiCommands: AnyCommand[] = [
  defineCommand({
    id: "selectText",
    label: "Select text",
    category: "document",
    icon: TextCursorInput,
    surfaces: [],
    description:
      "Select exact text in the document so the next command applies to it, or put the caret at its start or end. Without text, puts the caret at the start or end of the document.",
    args: s.object({
      text: s.optional(
        s.string({ maxLength: 2000, description: "Exact text to find, within one paragraph" }),
      ),
      occurrence: s.optional(
        s.number({ min: 1, integer: true, description: "Which match, from 1. Default 1" }),
      ),
      place: s.optional(
        s.enum(["select", "start", "end"] as const, { description: "Default select" }),
      ),
    }),
    run: ({ editor }, { text, occurrence, place }) => {
      const { doc } = editor.state;
      let from: number;
      let to: number;
      if (text) {
        const r = findText(doc, text, occurrence ?? 1);
        if (!r) return false;
        ({ from, to } = r);
      } else {
        const end = place === "end";
        const sel = end ? TextSelection.atEnd(doc) : TextSelection.atStart(doc);
        from = to = sel.from;
      }
      if (place === "start") to = from;
      if (place === "end") from = to;
      return editor.chain().focus().setTextSelection({ from, to }).run();
    },
  }),
  defineCommand({
    id: "insertText",
    label: "Write text",
    category: "document",
    icon: PenLine,
    surfaces: [],
    description:
      "Replace the selection with plain text, or insert it at the caret. A blank line starts a new paragraph. An empty string deletes the selection.",
    args: s.object({ text: s.string({ maxLength: 20000 }) }),
    run: ({ editor }, { text }) => {
      const chain = editor.chain().focus();
      if (!text) return chain.deleteSelection().run();
      const paras = text.replace(/\r\n?/g, "\n").split(/\n{2,}/);
      if (paras.length === 1) return chain.insertContent({ type: "text", text: paras[0] }).run();
      return chain
        .insertContent(
          paras.map((p) => ({ type: "paragraph", content: p ? [{ type: "text", text: p }] : [] })),
        )
        .run();
    },
  }),
];
