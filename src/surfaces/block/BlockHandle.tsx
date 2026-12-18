"use client";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { GripVertical, Plus, Repeat2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { ALL_COMMANDS, getCommand, type AnyCommand } from "@/registry";
import { CALLOUT_VARIANTS } from "@/editor/palette";
import { useCompose } from "../core/context";
import { runFromSurface } from "../core/run";
import { setDragSource } from "@/editor/extensions/blockMotion";
import { useStore } from "../core/store";
import { selectToolbarState } from "../core/state";
import { CommandItem, MenuContent, MenuRow, MenuSeparator, SubMenu, Tip } from "../core/ui";
import { InsertItems } from "../menus";

type Target = { pos: number; node: PMNode; dom: HTMLElement };

const MEDIA = ["image", "video", "audio", "embed", "file"];
const CALLOUT_LABELS: Record<string, string> = {
  info: "Info",
  success: "Success",
  warning: "Warning",
  danger: "Danger",
};

/** Hand ProseMirror the dragged slice so its drop handler moves the block. */
function startDragging(view: Editor["view"], sel: NodeSelection) {
  // The drag keeps the block NodeSelected, so ProseMirror's drop deletes it from there.
  view.dragging = { slice: sel.content(), move: true };
}

/** The top-level block at a document position. */
function blockAtPos(editor: Editor, pos: number): Target | null {
  const { doc } = editor.state;
  if (pos < 0 || pos > doc.content.size) return null;
  const $p = doc.resolve(pos);
  const start = $p.depth >= 1 ? $p.before(1) : pos;
  const node = doc.nodeAt(start);
  if (!node) return null;
  const dom = editor.view.nodeDOM(start);
  return dom instanceof HTMLElement ? { pos: start, node, dom } : null;
}

/** The top-level block under a DOM element. */
function blockFromElement(editor: Editor, el: Element | null): Target | null {
  const root = editor.view.dom;
  let cur = el;
  while (cur && cur.parentElement !== root) cur = cur.parentElement;
  if (!cur || !(cur instanceof HTMLElement)) return null;
  try {
    const inner = editor.view.posAtDOM(cur, 0);
    return blockAtPos(editor, inner);
  } catch {
    return null;
  }
}

const coarse = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

/**
 * Drag handle in the left margin (DESIGN.md "Block menu"). Shown on block hover, on keyboard
 * request (Mod-/) and, on touch, for the block holding the caret. Click opens the block menu;
 * drag moves the block with ProseMirror's drop cursor as the indicator line.
 */
export function BlockHandle({ container }: { container: HTMLElement | null }) {
  const ctx = useCompose();
  const { editor, ui } = ctx;
  const aiActive = useStore(ui, (s) => s.aiActive);
  const [target, setTarget] = useState<Target | null>(null);
  const [menu, setMenu] = useState<"block" | "insert" | null>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const plusRef = useRef<HTMLButtonElement>(null);
  const gripRef = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const menuOpen = menu !== null;

  // Place the handle beside the target's first line. Writes transform only.
  const place = useCallback(
    (t: Target | null) => {
      const h = handleRef.current;
      if (!h || !t || !container) return;
      const body = container.getBoundingClientRect();
      const r = t.dom.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(t.dom).lineHeight) || 24;
      const hh = h.offsetHeight || 24;
      const y = r.top - body.top + Math.max(0, Math.min(lh, r.height) / 2 - hh / 2);
      const x = Math.max(0, r.left - body.left - h.offsetWidth - 4);
      h.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    },
    [container],
  );

  useEffect(() => place(target), [target, place]);

  // Hover tracking (fine pointers).
  useEffect(() => {
    if (!container) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || menuOpen || !editor.isEditable) return;
      if (handleRef.current?.contains(e.target as Node)) return;
      cancelAnimationFrame(frame.current);
      const { clientX, clientY } = e;
      frame.current = requestAnimationFrame(() => {
        const content = editor.view.dom.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(editor.view.dom).paddingLeft) || 0;
        const x = Math.max(content.left + pad + 2, Math.min(clientX, content.right - 4));
        const t = blockFromElement(editor, document.elementFromPoint(x, clientY));
        setTarget((prev) => (prev?.pos === t?.pos && prev?.dom === t?.dom ? prev : t));
      });
    };
    const leave = (e: PointerEvent) => {
      if (menuOpen || handleRef.current?.contains(e.relatedTarget as Node)) return;
      if (!coarse()) setTarget(null);
    };
    const typing = () => !coarse() && !menuOpen && setTarget(null);
    container.addEventListener("pointermove", move);
    container.addEventListener("pointerleave", leave);
    editor.view.dom.addEventListener("keydown", typing);
    return () => {
      container.removeEventListener("pointermove", move);
      container.removeEventListener("pointerleave", leave);
      editor.view.dom.removeEventListener("keydown", typing);
      cancelAnimationFrame(frame.current);
    };
  }, [container, editor, menuOpen]);

  // Touch: follow the caret block; long-press (contextmenu) opens the block menu.
  useEffect(() => {
    const follow = () => {
      if (coarse() && !menuOpen && editor.isEditable)
        setTarget(blockAtPos(editor, editor.state.selection.from));
    };
    const longPress = (e: MouseEvent) => {
      if (!coarse()) return;
      const t = blockFromElement(editor, e.target as Element);
      if (!t) return;
      e.preventDefault();
      setTarget(t);
      setMenu("block");
    };
    // Keyboard: Mod-/ opens the block menu for the caret's block.
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "/" && !e.shiftKey && !e.altKey) {
        const t = blockAtPos(editor, editor.state.selection.from);
        if (!t) return;
        e.preventDefault();
        setTarget(t);
        setMenu("block");
      }
    };
    editor.on("selectionUpdate", follow);
    editor.on("update", follow);
    editor.view.dom.addEventListener("contextmenu", longPress);
    editor.view.dom.addEventListener("keydown", key);
    return () => {
      editor.off("selectionUpdate", follow);
      editor.off("update", follow);
      editor.view.dom.removeEventListener("contextmenu", longPress);
      editor.view.dom.removeEventListener("keydown", key);
    };
  }, [editor, menuOpen]);

  // Keep the target fresh after edits (positions shift).
  useEffect(() => {
    const refresh = () => {
      setTarget((t) => {
        if (!t) return t;
        if (!t.dom.isConnected) return null;
        const fresh = blockFromElement(editor, t.dom.firstElementChild ?? t.dom);
        return fresh ?? null;
      });
    };
    editor.on("update", refresh);
    return () => {
      editor.off("update", refresh);
    };
  }, [editor]);

  const select = (mode: "node" | "text") => {
    if (!target) return;
    const { state, view } = editor;
    const node = state.doc.nodeAt(target.pos);
    if (!node) return;
    const sel =
      mode === "node" || node.isAtom || node.type.name === "table"
        ? NodeSelection.create(state.doc, target.pos)
        : TextSelection.near(state.doc.resolve(target.pos + 1));
    view.dispatch(state.tr.setSelection(sel));
  };

  const run = (c: AnyCommand | string, args?: unknown, mode: "node" | "text" = "text") => {
    select(mode);
    return runFromSurface(ctx, c, { args, anchor: gripRef.current });
  };

  const turnInto = (c: AnyCommand) => {
    if (!target) return;
    const end = target.pos + target.node.nodeSize - 1;
    editor
      .chain()
      .focus()
      .setTextSelection({ from: target.pos + 1, to: Math.max(target.pos + 1, end) })
      .clearNodes()
      .run();
    // A heading or paragraph target applies directly; lists, quote, callout and toggle wrap.
    if (c.id !== "paragraph") void runFromSurface(ctx, c);
  };

  const insertBelow = (c: AnyCommand) => {
    if (!target) return;
    const { node, pos } = target;
    const chain = editor.chain().focus();
    if (node.type.name === "paragraph" && node.content.size === 0)
      chain.setTextSelection(pos + 1).run();
    else
      chain
        .insertContentAt(pos + node.nodeSize, { type: "paragraph" })
        .setTextSelection(pos + node.nodeSize + 1)
        .run();
    void runFromSurface(ctx, c, { anchor: plusRef.current });
  };

  // Drag: select the block, hand ProseMirror the slice; PM moves it on drop and draws the indicator.
  const onDragStart = (e: React.DragEvent) => {
    if (!target) return;
    const { view, state } = editor;
    const sel = NodeSelection.create(state.doc, target.pos);
    view.dispatch(state.tr.setSelection(sel));
    const slice = sel.content();
    const { dom, text } = view.serializeForClipboard(slice);
    e.dataTransfer.clearData();
    e.dataTransfer.setData("text/html", dom.innerHTML);
    e.dataTransfer.setData("text/plain", text);
    e.dataTransfer.effectAllowed = "move";
    const ghost = document.createElement("div");
    ghost.className = "cx-drag-ghost";
    ghost.textContent = target.node.textContent.slice(0, 120) || getBlockLabel(target.node);
    document.body.append(ghost);
    e.dataTransfer.setDragImage(ghost, 12, 12);
    setTimeout(() => ghost.remove(), 0);
    startDragging(view, sel);
    setDragSource(view, target.pos);
    handleRef.current?.setAttribute("data-dragging", "");
    ctx.announce(`Moving ${getBlockLabel(target.node)}. Drop it where the line appears.`);
  };
  const onDragEnd = () => {
    handleRef.current?.removeAttribute("data-dragging");
    setDragSource(editor.view, null);
    setTarget(null);
  };

  const state = selectToolbarState(editor, ["block", "slash"]);
  const node = target?.node;
  const isTextBlock = !!node && !node.isAtom && !["table", "columns"].includes(node.type.name);
  const turnIntoCmds = ALL_COMMANDS.filter((c) => c.turnInto);
  const blockCmds = ["moveBlockUp", "moveBlockDown", "duplicateBlock", "deleteBlock"].map(
    getCommand,
  );
  const visible = !!target && !aiActive && editor.isEditable;

  return (
    <div className="cx-handle" ref={handleRef} data-visible={visible || menuOpen ? "" : undefined}>
      <DropdownMenu.Root
        open={menu === "insert"}
        onOpenChange={(o) => setMenu(o ? "insert" : null)}
        modal={false}
      >
        <Tip label="Insert below">
          <DropdownMenu.Trigger asChild>
            <button
              ref={plusRef}
              type="button"
              className="cx-btn cx-handle-plus"
              aria-label="Insert below"
              tabIndex={visible ? 0 : -1}
            >
              <Plus size={16} aria-hidden />
            </button>
          </DropdownMenu.Trigger>
        </Tip>
        <MenuContent label="Insert" side="bottom">
          <InsertItemsBelow state={state} onPick={insertBelow} />
        </MenuContent>
      </DropdownMenu.Root>
      <DropdownMenu.Root
        open={menu === "block"}
        onOpenChange={(o) => setMenu(o ? "block" : null)}
        modal={false}
      >
        {/* Radix triggers open on pointer-down and cancel it, which would block native drag.
            The grip is a plain button; this invisible trigger only anchors the menu. */}
        <DropdownMenu.Trigger asChild>
          <span className="cx-grip-anchor" aria-hidden tabIndex={-1} />
        </DropdownMenu.Trigger>
        <Tip label="Drag to move, click for options">
          <button
            ref={gripRef}
            type="button"
            className="cx-btn cx-grip"
            aria-label={node ? `Block options: ${getBlockLabel(node)}` : "Block options"}
            aria-haspopup="menu"
            aria-expanded={menu === "block"}
            draggable
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onClick={() => setMenu((m) => (m === "block" ? null : "block"))}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setMenu("block");
              }
            }}
            tabIndex={visible ? 0 : -1}
          >
            <GripVertical size={16} aria-hidden />
          </button>
        </Tip>
        <MenuContent
          label="Block"
          side="bottom"
          onCloseAutoFocus={(e) => {
            // Runs when the exit animation ends. Only reclaim focus if nothing else took it
            // (a menu reopened meanwhile must keep it), and do it now, not on the next frame.
            e.preventDefault();
            const a = document.activeElement;
            if (!a || a === document.body || handleRef.current?.contains(a)) editor.view.focus();
          }}
        >
          {isTextBlock && (
            <SubMenu icon={Repeat2} label="Turn into">
              {turnIntoCmds.map((c) => (
                <CommandItem
                  key={c.id}
                  cmd={c}
                  active={state.active[c.id]}
                  onSelect={() => turnInto(c)}
                />
              ))}
            </SubMenu>
          )}
          {node?.type.name === "callout" && (
            <SubMenu
              icon={getCommand("calloutStyle").icon}
              label={getCommand("calloutStyle").label}
            >
              <DropdownMenu.RadioGroup value={node.attrs.variant}>
                {CALLOUT_VARIANTS.map((v) => (
                  <DropdownMenu.RadioItem
                    key={v}
                    value={v}
                    className="cx-item"
                    onSelect={() => run("calloutStyle", { variant: v })}
                  >
                    <MenuRow label={CALLOUT_LABELS[v]} checked={node.attrs.variant === v} />
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </SubMenu>
          )}
          {node?.type.name === "columns" && (
            <SubMenu icon={getCommand("columnCount").icon} label={getCommand("columnCount").label}>
              <DropdownMenu.RadioGroup value={String(node.childCount)}>
                {[1, 2, 3, 4].map((n) => (
                  <DropdownMenu.RadioItem
                    key={n}
                    value={String(n)}
                    className="cx-item"
                    onSelect={() => run("columnCount", { count: n })}
                  >
                    <MenuRow
                      label={n === 1 ? "One column (remove)" : `${n} columns`}
                      checked={node.childCount === n}
                    />
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </SubMenu>
          )}
          {node && MEDIA.includes(node.type.name) && (
            <SubMenu icon={getCommand("mediaAlign").icon} label={getCommand("mediaAlign").label}>
              <DropdownMenu.RadioGroup value={node.attrs.align ?? "center"}>
                {(["left", "center", "right"] as const).map((a) => (
                  <DropdownMenu.RadioItem
                    key={a}
                    value={a}
                    className="cx-item"
                    onSelect={() => run("mediaAlign", { align: a }, "node")}
                  >
                    <MenuRow
                      label={{ left: "Left", center: "Centre", right: "Right" }[a]}
                      checked={(node.attrs.align ?? "center") === a}
                    />
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </SubMenu>
          )}
          {(isTextBlock ||
            node?.type.name === "callout" ||
            node?.type.name === "columns" ||
            (node && MEDIA.includes(node.type.name))) && <MenuSeparator />}
          {blockCmds.map((c) => {
            if (c.id === "deleteBlock") return null;
            let enabled = true;
            if (target && (c.id === "moveBlockUp" || c.id === "moveBlockDown")) {
              const $p = editor.state.doc.resolve(target.pos);
              const idx = $p.index(0);
              enabled = c.id === "moveBlockUp" ? idx > 0 : idx < editor.state.doc.childCount - 1;
            }
            return (
              <CommandItem
                key={c.id}
                cmd={c}
                disabled={!enabled}
                onSelect={() => run(c, undefined, "node")}
              />
            );
          })}
          <MenuSeparator />
          <CommandItem
            cmd={getCommand("deleteBlock")}
            onSelect={() => run("deleteBlock", undefined, "node")}
          />
        </MenuContent>
      </DropdownMenu.Root>
    </div>
  );
}

/** The Insert list, with each pick inserting below the handle's block. */
function InsertItemsBelow({
  state,
  onPick,
}: {
  state: ReturnType<typeof selectToolbarState>;
  onPick: (c: AnyCommand) => void;
}) {
  return <InsertItems state={state} onPickOverride={onPick} />;
}

export function getBlockLabel(node: PMNode): string {
  const map: Record<string, string> = {
    paragraph: "Text",
    heading: `Heading ${node.attrs.level}`,
    bulletList: "Bulleted list",
    orderedList: "Numbered list",
    taskList: "Checklist",
    details: "Toggle list",
    blockquote: "Quote",
    codeBlock: "Code block",
    callout: "Callout",
    image: "Image",
    video: "Video",
    audio: "Audio",
    file: "File",
    embed: "Embed",
    table: "Table",
    columns: "Columns",
    horizontalRule: "Divider",
    blockEquation: "Equation",
    tableOfContents: "Table of contents",
  };
  return map[node.type.name] ?? node.type.name;
}
