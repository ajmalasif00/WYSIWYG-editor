import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { exitSuggestion } from "@tiptap/suggestion";
import { insertMenu, type AnyCommand } from "@/registry";
import { createStore, type Store } from "../core/store";

export type SlashState = {
  open: boolean;
  query: string;
  items: AnyCommand[];
  index: number;
  range: Range | null;
  rect: DOMRect | null;
};

export const SLASH_KEY = new PluginKey("slashMenu");

/** Rank "/" menu items: label prefix, then word prefix, then keyword, then substring. */
export function filterSlash(
  query: string,
  items: AnyCommand[] = insertMenu().flatMap((g) => g.items),
): AnyCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const score = (c: AnyCommand) => {
    const label = c.label.toLowerCase();
    if (label.startsWith(q)) return 0;
    if (label.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    if (c.keywords?.some((k) => k.toLowerCase().startsWith(q))) return 2;
    if (label.includes(q) || c.keywords?.some((k) => k.toLowerCase().includes(q))) return 3;
    if (c.insertGroup?.toLowerCase().startsWith(q)) return 4;
    return -1;
  };
  return items
    .map((c, i) => ({ c, s: score(c), i }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.c);
}

export function createSlashStore(): Store<SlashState> {
  return createStore<SlashState>({
    open: false,
    query: "",
    items: [],
    index: 0,
    range: null,
    rect: null,
  });
}

/** "/" on an empty line opens a searchable list of every insert and convert command. */
export function SlashMenuExtension(
  store: Store<SlashState>,
  onSelect: (editor: Editor, cmd: AnyCommand, range: Range) => void,
) {
  return Extension.create({
    name: "slashMenu",
    addProseMirrorPlugins() {
      const editor = this.editor;
      return [
        Suggestion<AnyCommand, AnyCommand>({
          editor,
          pluginKey: SLASH_KEY,
          char: "/",
          allowSpaces: true,
          // Only at the start of a paragraph (an empty line, or a line the user starts with "/").
          allow: ({ state, range }) => {
            const $from = state.doc.resolve(range.from);
            return (
              $from.parent.type.name === "paragraph" &&
              $from.parentOffset === 0 &&
              !editor.isActive("codeBlock")
            );
          },
          items: ({ query }) => (query.length > 40 ? [] : filterSlash(query)),
          command: ({ editor: e, range, props }) => onSelect(e, props, range),
          render: () => {
            let latest: { command: (c: AnyCommand) => void } | null = null;
            const sync = (p: {
              query: string;
              items: AnyCommand[];
              range: Range;
              clientRect?: (() => DOMRect | null) | null;
              command: (c: AnyCommand) => void;
            }) => {
              latest = p;
              const prev = store.get();
              store.set({
                open: true,
                query: p.query,
                items: p.items,
                index:
                  prev.open && prev.query === p.query
                    ? Math.min(prev.index, Math.max(0, p.items.length - 1))
                    : 0,
                range: p.range,
                rect: p.clientRect?.() ?? null,
              });
            };
            return {
              onStart: sync,
              onUpdate: sync,
              onExit: () => {
                latest = null;
                store.set({ open: false, items: [], range: null, rect: null, index: 0 });
              },
              onKeyDown: ({ event }) => {
                const s = store.get();
                if (!s.open) return false;
                const n = s.items.length;
                if (event.key === "ArrowDown") {
                  if (n) store.set({ index: (s.index + 1) % n });
                  return true;
                }
                if (event.key === "ArrowUp") {
                  if (n) store.set({ index: (s.index - 1 + n) % n });
                  return true;
                }
                if (event.key === "Home" && n) {
                  store.set({ index: 0 });
                  return true;
                }
                if (event.key === "End" && n) {
                  store.set({ index: n - 1 });
                  return true;
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  const item = s.items[s.index];
                  if (item && latest) {
                    latest.command(item);
                    return true;
                  }
                  return event.key === "Enter" && n === 0 ? false : event.key === "Tab";
                }
                if (event.key === "Escape") {
                  exitSuggestion(editor.view, SLASH_KEY);
                  return true;
                }
                return false;
              },
            };
          },
        }),
      ];
    },
  });
}
