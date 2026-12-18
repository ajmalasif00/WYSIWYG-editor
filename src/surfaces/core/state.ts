import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ALL_COMMANDS, isEnabled, type Surface } from "@/registry";

export type ToolbarState = {
  active: Record<string, boolean>;
  enabled: Record<string, boolean>;
  blockType: string;
  fontSize: number | null;
  textColor: string | null;
  highlight: string | null;
  align: string;
  lineSpacing: string | null;
  listStyle: string | null;
  inList: "bulletList" | "orderedList" | null;
  editable: boolean;
};

const BLOCK_TYPES = ["heading1", "heading2", "heading3", "paragraph"];

export function selectToolbarState(editor: Editor, surfaces: Surface[]): ToolbarState {
  const active: Record<string, boolean> = {};
  const enabled: Record<string, boolean> = {};
  for (const c of ALL_COMMANDS) {
    if (!c.surfaces.some((s) => surfaces.includes(s))) continue;
    if (c.isActive) active[c.id] = c.isActive(editor);
    if (c.isEnabled) enabled[c.id] = isEnabled(c, editor);
  }
  const ts = editor.getAttributes("textStyle");
  const block = editor.state.selection.$from.parent;
  const inList = editor.isActive("orderedList")
    ? "orderedList"
    : editor.isActive("bulletList")
      ? "bulletList"
      : null;
  return {
    active,
    enabled,
    blockType: BLOCK_TYPES.find((id) => active[id]) ?? "paragraph",
    fontSize: ts.fontSize ? parseInt(ts.fontSize, 10) : null,
    textColor: editor.getAttributes("textColor").color ?? null,
    highlight: editor.isActive("highlight")
      ? (editor.getAttributes("highlight").color ?? "yellow")
      : null,
    align: (block.attrs.textAlign as string) ?? "left",
    lineSpacing: (block.attrs.lineSpacing as string) ?? null,
    listStyle: inList ? (editor.getAttributes(inList).listStyle ?? null) : null,
    inList,
    editable: editor.isEditable,
  };
}

/** Re-renders only when the selected state changes, never on every transaction (hard rule 5). */
export function useToolbarState(editor: Editor, surfaces: Surface[]): ToolbarState {
  return useEditorState({ editor, selector: ({ editor: e }) => selectToolbarState(e, surfaces) });
}
