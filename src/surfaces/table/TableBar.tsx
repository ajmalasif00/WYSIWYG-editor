"use client";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Columns3, PanelTop, Rows3, SquareDashed } from "lucide-react";
import { DropdownMenu, Toolbar } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { commandsFor, getCommand, isEnabled } from "@/registry";
import { useCompose } from "../core/context";
import { useFloating } from "../core/floating";
import { runFromSurface } from "../core/run";
import { useStore } from "../core/store";
import { Button, CommandItem, MenuContent, Tip } from "../core/ui";

/** The DOM element of the table around the selection, if any. */
function tableElement(editor: Editor): HTMLElement | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === "table") {
      const dom = editor.view.nodeDOM($from.before(d));
      if (dom instanceof HTMLElement) return (dom.closest(".tableWrapper") as HTMLElement) ?? dom;
    }
  }
  return null;
}

const GROUPS = [
  { id: "row", label: "Row", icon: Rows3 },
  { id: "column", label: "Column", icon: Columns3 },
  { id: "cell", label: "Cell", icon: SquareDashed },
  { id: "header", label: "Header", icon: PanelTop },
] as const;

/** Contextual bar while the caret is in a table (DESIGN.md "Table bar"). */
export function TableBar() {
  const ctx = useCompose();
  const { editor, ui } = ctx;
  const aiActive = useStore(ui, (s) => s.aiActive);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const inTable = e.isActive("table") && e.isEditable;
      const enabled: Record<string, boolean> = {};
      if (inTable) for (const c of commandsFor("table")) enabled[c.id] = isEnabled(c, e);
      return { inTable, enabled, from: e.state.selection.from };
    },
  });
  const [focused, setFocused] = useState(() => editor.isFocused);
  const [barFocus, setBarFocus] = useState(false);
  const [menuOpen, setMenuOpen] = useState(0);
  const floatRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const on = () => setFocused(true);
    const off = () => setFocused(false);
    editor.on("focus", on);
    editor.on("blur", off);
    return () => {
      editor.off("focus", on);
      editor.off("blur", off);
    };
  }, [editor]);

  const open = !!s?.inTable && (focused || barFocus || menuOpen > 0) && !aiActive;
  useFloating(open, floatRef, () => tableElement(editor), "top-start", [s?.from]);

  if (!open || !s) return null;
  const cmds = commandsFor("table");
  return (
    <div
      className="cx-float"
      ref={floatRef}
      onFocus={() => setBarFocus(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setBarFocus(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          editor.commands.focus();
        }
      }}
    >
      <Toolbar.Root
        className="cx-bar"
        aria-label="Table"
        ref={setHost}
        onMouseDown={(e) =>
          e.target instanceof Element && e.target.closest("button") && e.preventDefault()
        }
      >
        {GROUPS.map((g) => {
          const items = cmds.filter((c) => c.group === g.id);
          return (
            <DropdownMenu.Root
              key={g.id}
              modal={false}
              onOpenChange={(o) => setMenuOpen((n) => Math.max(0, n + (o ? 1 : -1)))}
            >
              <Tip label={`${g.label} options`}>
                <DropdownMenu.Trigger asChild>
                  <Toolbar.Button asChild>
                    <Button icon={g.icon} label={g.label} chevron />
                  </Toolbar.Button>
                </DropdownMenu.Trigger>
              </Tip>
              <MenuContent
                label={g.label}
                container={host}
                onCloseAutoFocus={(e) => e.preventDefault()}
              >
                {items.map((c) => (
                  <CommandItem
                    key={c.id}
                    cmd={c}
                    disabled={!s.enabled[c.id]}
                    onSelect={() => runFromSurface(ctx, c)}
                  />
                ))}
              </MenuContent>
            </DropdownMenu.Root>
          );
        })}
        <Toolbar.Separator className="cx-sep" />
        <Tip label={getCommand("deleteTable").label}>
          <Toolbar.Button asChild>
            <Button
              icon={getCommand("deleteTable").icon}
              label={getCommand("deleteTable").label}
              variant="danger"
              disabled={!s.enabled.deleteTable}
              onClick={() => runFromSurface(ctx, "deleteTable")}
            />
          </Toolbar.Button>
        </Tip>
      </Toolbar.Root>
    </div>
  );
}
