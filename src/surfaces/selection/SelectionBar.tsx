"use client";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { CellSelection } from "@tiptap/pm/tables";
import { NodeSelection } from "@tiptap/pm/state";
import { Sparkles } from "lucide-react";
import { DropdownMenu, Toolbar } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { commandsFor, getCommand } from "@/registry";
import { useCompose } from "../core/context";
import { useFloating } from "../core/floating";
import { keepKeyboardFocus, runFromSurface } from "../core/run";
import { useStore } from "../core/store";
import { useToolbarState } from "../core/state";
import { Button, MenuContent, Tip } from "../core/ui";
import { BlockTypeItems, ColorItems, iconOf } from "../menus";

const MARKS = ["bold", "italic", "underline", "strike"];

function hasTextSelection(editor: Editor) {
  const { selection } = editor.state;
  if (selection.empty || selection instanceof NodeSelection || selection instanceof CellSelection)
    return false;
  if (editor.isActive("codeBlock")) return false;
  return editor.state.doc.textBetween(selection.from, selection.to, " ").trim().length > 0;
}

/** Floating bar over selected text (DESIGN.md "Selection bar"). */
export function SelectionBar({ onAskAi }: { onAskAi?: () => void }) {
  const ctx = useCompose();
  const { editor, ui } = ctx;
  const aiActive = useStore(ui, (s) => s.aiActive);
  const menuOpen = useStore(ui, (s) => s.menuOpen > 0);
  const inputOpen = useStore(ui, (s) => !!s.input);
  const sel = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      show: hasTextSelection(e) && e.isEditable,
      from: e.state.selection.from,
      to: e.state.selection.to,
    }),
  });
  const [focused, setFocused] = useState(() => editor.isFocused);
  const [barFocus, setBarFocus] = useState(false);
  const [mouseDown, setMouseDown] = useState(false);
  const floatRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    const dom = editor.view.dom;
    // Wait for a mouse button to lift so the bar does not jump around while dragging a
    // selection. Mouse only: touch sends compatibility mouse events that can arrive unpaired
    // (a long-press has no mouseup), which would keep the bar hidden.
    const down = (e: PointerEvent) =>
      e.pointerType === "mouse" && e.button === 0 && setMouseDown(true);
    const up = () => setMouseDown(false);
    // Alt+F10 moves focus into the bar (common editor convention); Esc returns.
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.key === "F10" && barRef.current) {
        e.preventDefault();
        barRef.current.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
      }
    };
    editor.on("focus", onFocus);
    editor.on("blur", onBlur);
    dom.addEventListener("pointerdown", down);
    dom.addEventListener("keydown", key);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      editor.off("focus", onFocus);
      editor.off("blur", onBlur);
      dom.removeEventListener("pointerdown", down);
      dom.removeEventListener("keydown", key);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [editor]);

  const open =
    !!sel?.show && (focused || barFocus || menuOpen) && !aiActive && !mouseDown && !inputOpen;

  useFloating(
    open,
    floatRef,
    () => ({
      getBoundingClientRect: () => {
        const { from, to } = editor.state.selection;
        const a = editor.view.coordsAtPos(from);
        const b = editor.view.coordsAtPos(to, -1);
        const top = Math.min(a.top, b.top);
        const bottom = Math.max(a.bottom, b.bottom);
        const sameLine = Math.abs(a.top - b.top) < 4;
        const left = sameLine
          ? Math.min(a.left, b.right)
          : editor.view.dom.getBoundingClientRect().left;
        const right = sameLine
          ? Math.max(a.left, b.right)
          : editor.view.dom.getBoundingClientRect().right;
        return {
          x: left,
          y: top,
          top,
          bottom,
          left,
          right,
          width: right - left,
          height: bottom - top,
        };
      },
      contextElement: editor.view.dom,
    }),
    "top",
    [sel?.from, sel?.to],
  );

  if (!open) return null;
  return (
    <div
      className="cx-float"
      ref={floatRef}
      onFocus={() => setBarFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setBarFocus(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          editor.commands.focus();
        }
      }}
    >
      <SelectionBarContent barRef={barRef} onAskAi={onAskAi} />
    </div>
  );
}

function SelectionBarContent({
  barRef,
  onAskAi,
}: {
  barRef: React.RefObject<HTMLDivElement | null>;
  onAskAi?: () => void;
}) {
  const ctx = useCompose();
  const { editor, ui } = ctx;
  const state = useToolbarState(editor, ["selection"]);
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  const menu = (label: string, trigger: ReactNode, body: ReactNode) => (
    <DropdownMenu.Root
      modal={false}
      onOpenChange={(o) => ui.set((s) => ({ menuOpen: Math.max(0, s.menuOpen + (o ? 1 : -1)) }))}
    >
      <Tip label={label}>
        <DropdownMenu.Trigger asChild>
          <Toolbar.Button asChild>{trigger}</Toolbar.Button>
        </DropdownMenu.Trigger>
      </Tip>
      <MenuContent label={label} container={host} onCloseAutoFocus={(e) => e.preventDefault()}>
        {body}
      </MenuContent>
    </DropdownMenu.Root>
  );
  const cmdButton = (id: "inlineCode" | "link") => {
    const c = getCommand(id);
    return (
      <Tip key={id} label={c.label} shortcut={c.shortcut}>
        <Toolbar.Button asChild>
          <Button
            icon={c.icon}
            label={c.label}
            shortcut={c.shortcut}
            active={state.active[id]}
            aria-pressed={id === "inlineCode" ? !!state.active[id] : undefined}
            onClick={(e) =>
              keepKeyboardFocus({ detail: e.detail, currentTarget: e.currentTarget }, () =>
                runFromSurface(ctx, c, { anchor: e.currentTarget }),
              )
            }
          />
        </Toolbar.Button>
      </Tip>
    );
  };
  const blockType = getCommand(state.blockType);
  const ids = commandsFor("selection").map((c) => c.id);

  return (
    <Toolbar.Root
      className="cx-bar"
      aria-label="Selection formatting"
      ref={(el) => {
        barRef.current = el;
        setHost(el);
      }}
      onMouseDown={(e) => {
        // Keep the text selection and editor focus while clicking bar buttons.
        if ((e.target as HTMLElement).closest("button")) e.preventDefault();
      }}
    >
      {menu(
        "Block type",
        <Button
          icon={blockType.icon}
          label={blockType.label}
          aria-label={`Block type: ${blockType.label}`}
          chevron
        />,
        <BlockTypeItems state={state} />,
      )}
      {MARKS.filter((id) => ids.includes(id)).map((id) => {
        const c = getCommand(id);
        return (
          <Tip key={id} label={c.label} shortcut={c.shortcut}>
            <Toolbar.Button asChild>
              <Button
                icon={c.icon}
                label={c.label}
                showLabel={false}
                shortcut={c.shortcut}
                aria-pressed={!!state.active[id]}
                onClick={(e) =>
                  keepKeyboardFocus({ detail: e.detail, currentTarget: e.currentTarget }, () =>
                    runFromSurface(ctx, c),
                  )
                }
              />
            </Toolbar.Button>
          </Tip>
        );
      })}
      {cmdButton("inlineCode")}
      {menu(
        "Text colour",
        <Button icon={iconOf("textColor")} label="Colour" chevron active={!!state.textColor} />,
        <ColorItems state={state} kind="textColor" />,
      )}
      {menu(
        "Highlight",
        <Button icon={iconOf("highlight")} label="Highlight" chevron active={!!state.highlight} />,
        <ColorItems state={state} kind="highlight" />,
      )}
      {cmdButton("link")}
      {onAskAi && (
        <Tip label="Ask AI about the selection">
          <Toolbar.Button asChild>
            <Button icon={Sparkles} label="Ask AI" onClick={onAskAi} />
          </Toolbar.Button>
        </Tip>
      )}
    </Toolbar.Root>
  );
}
