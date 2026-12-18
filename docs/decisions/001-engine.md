# 001: Editor engine

Status: **Accepted.** Tiptap v3 (ProseMirror).
Date: 2026-12-18

## Context

`CLAUDE.md` Step 1: build the same sample document (headings, lists, a table, an image, links) in Tiptap and Lexical, and measure:
- the editor chunk's shipped size (gzip),
- typing latency on a 5,000-word document,
- how much work tables, columns and a drag handle take.

The default is Tiptap unless Lexical wins clearly and can do tables and columns without heavy custom work.

## Method

- Both editors were built as throwaway routes (`/playground/bakeoff/{tiptap,lexical}`), loaded with `next/dynamic` so each engine is its own chunk. Both load the same HTML. The routes and Lexical packages were removed after measuring.
- Versions: `@tiptap/*` 3.35.2; `lexical` and `@lexical/*` 0.54.0. Next 16.5.3 production build (`next start`).
- **Size:** gzip (level 9) of every JS file the route loads, minus the files the empty `/playground` route loads. This is what the editor adds to a page.
- **Typing:** Playwright and Chromium headless. A generated 5,065-word document (headings and paragraphs). The caret goes to the end of paragraph 50 and 220 characters are typed at 40 ms intervals. Two measures:
  - main-thread CPU per keystroke: CDP `Performance.getMetrics` `TaskDuration` delta ÷ keys;
  - Event Timing `keydown` entries ≥ 16 ms (the API's minimum threshold). This includes presentation delay, so it is bounded below by about one frame.
- Each run was done at 1× and with 4× CPU throttling (a rough mid-range-laptop stand-in), twice.
- Machine: the developer's Mac (Apple Silicon), Node 26, Chromium headless shell 160.

## Results

| Measure | Tiptap | Lexical |
| --- | --- | --- |
| Editor JS added, gzip | **144.5 KB** | **116.1 KB** |
| CPU per keystroke, 1× (run 1 / run 2) | 3.99 / 4.14 ms | 5.94 / 5.76 ms |
| CPU per keystroke, 4× throttle | 6.31 / 6.65 ms | 11.84 / 11.89 ms |
| Keydowns ≥ 16 ms, 1× | 79 / 83 of 220 | 132 / 128 of 220 |
| Keydowns ≥ 16 ms, 4× | 105 / 111 of 220 | 220 / 220 of 220 |
| Event Timing keydown p95 | 16 ms | 24 ms |

### Effort for tables, columns, drag handle (and image)

| Feature | Tiptap | Lexical |
| --- | --- | --- |
| Tables | Official `TableKit`: add/delete rows and columns, merge/split, header row/column/cell, resize. 1 line. | Official `@lexical/table`: nodes and a plugin. Row/column operations exist as `$` helpers; UI wiring is ours. |
| Columns | No free official node. Custom `columns`/`column` node pair (about 80 lines). | No package. Playground `LayoutContainerNode`/`LayoutItemNode` must be copied and kept up to date (about 300 lines). |
| Drag handle | Official `@tiptap/extension-drag-handle-react` (stable). | `DraggableBlockPlugin_EXPERIMENTAL`: positioning and drop logic are supplied by us, API marked unstable. |
| Image | Official `@tiptap/extension-image`. | No package. A custom `DecoratorNode` was needed for the bake-off (65 lines). |
| Extras we need (toggle, equation, TOC, emoji, markdown, menus) | Official: `details`, `mathematics`, `table-of-contents`, `emoji`, `@tiptap/markdown`, `BubbleMenu`, `Suggestion`. | Mostly playground code to copy, not packages. |

## Decision

**Tiptap v3.** Lexical is 28 KB (gzip) smaller. But it is slower on the typing path, about 1.4× the CPU per keystroke at 1× and 1.8× at 4× throttle. It also needs more custom work for columns, image and drag, and several features we need. Lexical does not "win clearly", so the default stands.

## Consequences

- Editor budget is set from the Tiptap number: the core editor's lazy chunk must stay at or under **160 KB gzip**. That is the measured 144.5 KB plus about 10% headroom for our own extensions. Heavy surfaces (emoji data, equation/KaTeX, import/export, AI panel) load on first use and are budgeted separately in `size-budget.json`.
- `shouldRerenderOnTransaction: false` and `useEditorState` selectors are mandatory in React (hard rule 5).
- Typing budget (`DESIGN.md`): p95 ≤ 16 ms. Tiptap's Event Timing p95 was 16 ms, at the frame floor of the measure.
