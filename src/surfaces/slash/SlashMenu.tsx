"use client";
import { useEffect, useId, useRef } from "react";
import { formatShortcut, INSERT_GROUPS, type AnyCommand } from "@/registry";
import { useCompose } from "../core/context";
import { useFloating } from "../core/floating";
import { useStore, type Store } from "../core/store";
import type { SlashState } from "./slash";

/** The "/" menu: a listbox bound to the editor (aria-activedescendant), grouped like Insert. */
export function SlashMenu({
  store,
  onPick,
}: {
  store: Store<SlashState>;
  onPick: (c: AnyCommand) => void;
}) {
  const { editor, announce } = useCompose();
  const open = useStore(store, (s) => s.open);
  const items = useStore(store, (s) => s.items);
  const index = useStore(store, (s) => s.index);
  const query = useStore(store, (s) => s.query);
  const floatRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const optionId = (i: number) => `${baseId}-opt-${i}`;
  const listId = `${baseId}-list`;

  useFloating(
    open,
    floatRef,
    () => ({
      getBoundingClientRect: () => store.get().rect ?? new DOMRect(),
      contextElement: editor.view.dom,
    }),
    "bottom-start",
    [query],
  );

  // Bind the listbox to the editor for assistive tech.
  useEffect(() => {
    const dom = editor.view.dom;
    if (!open) {
      dom.removeAttribute("aria-activedescendant");
      dom.removeAttribute("aria-controls");
      return;
    }
    // aria-expanded is not allowed on a textbox (ARIA 1.2), so the open state is carried by
    // aria-controls + aria-activedescendant and the announcement below.
    dom.setAttribute("aria-controls", listId);
    if (items.length) dom.setAttribute("aria-activedescendant", optionId(index));
    else dom.removeAttribute("aria-activedescendant");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, items.length, editor, listId]);

  useEffect(() => {
    if (open) announce(items.length ? `${items.length} commands` : "No match");
  }, [open, items.length, announce]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[id="${optionId(index)}"]`)
      ?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  if (!open) return null;
  const option = (c: AnyCommand, idx: number) => {
    const Icon = c.icon;
    return (
      <div
        key={c.id}
        id={optionId(idx)}
        role="option"
        aria-selected={idx === index}
        className="cx-item"
        onMouseMove={() => store.get().index !== idx && store.set({ index: idx })}
        onClick={() => onPick(c)}
      >
        <span className="cx-slash-icon" aria-hidden>
          <Icon size={16} />
        </span>
        <span className="cx-item-label">{c.label}</span>
        {c.shortcut ? (
          <span className="cx-item-hint">{formatShortcut(c.shortcut)}</span>
        ) : query.trim() ? (
          <span className="cx-item-hint">{c.insertGroup}</span>
        ) : null}
      </div>
    );
  };
  return (
    <div className="cx-float" ref={floatRef}>
      <div
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Insert"
        className="cx-menu cx-slash"
        data-state="open"
        onMouseDown={(e) => e.preventDefault()}
      >
        {items.length === 0 && <div className="cx-slash-empty">No match for “{query}”</div>}
        {query.trim()
          ? items.map((c, idx) => option(c, idx))
          : INSERT_GROUPS.map((group) => {
              const groupItems = items.filter((c) => c.insertGroup === group);
              if (!groupItems.length) return null;
              return (
                <div role="group" aria-labelledby={`${baseId}-${group}`} key={group}>
                  <div className="cx-menu-label" id={`${baseId}-${group}`} role="presentation">
                    {group}
                  </div>
                  {groupItems.map((c) => option(c, items.indexOf(c)))}
                </div>
              );
            })}
      </div>
    </div>
  );
}
