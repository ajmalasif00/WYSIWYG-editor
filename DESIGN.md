# DESIGN.md

Design specification for Compose (working name), a polished, intuitive WYSIWYG editor. Pair this with `CLAUDE.md`. Values marked **proposed** are starting points to confirm against the real dashboard.

## Principles

1. **Writing comes first.** Chrome stays quiet until needed. The text area is the hero.
2. **Say what it is.** Menus have text labels. Only the most universal actions are icon-only.
3. **One name, one place.** A function has the same name and icon on every surface.
4. **Disclose progressively.** Common things are visible. Rare things sit in labelled overflow menus, never behind a scroll arrow.
5. **Motion explains, never decorates.** Every animation shows where something came from or went. Nothing moves while you type.
6. **Fast and light.** It must not feel heavy on the page.
7. **Both themes are first-class.** Neither is an afterthought.

## Anatomy

| Surface | What it is | Opens when |
| --- | --- | --- |
| Top bar | Persistent toolbar, grouped by category, with a "More" overflow | Always visible |
| Selection bar | Floating bar over selected text | Text is selected |
| "/" menu | Searchable insert and convert list at the caret | User types "/" on an empty line |
| Block menu | Turn into, Duplicate, Delete | User clicks a block's drag handle |
| Table bar | Floating bar for cell, row, column, delete table | Caret is inside a table |
| AI takeover | The editor becomes the AI prompt, with the beam round the whole editor | User clicks the AI button |

### Categories

**Text, Paragraph, Insert, Document.** AI is not a category.

| Category | Contains |
| --- | --- |
| Text | Block type, font size, bold, italic, underline, strikethrough, colour, highlight, link. Under "More text styles": inline code, superscript, subscript, keyboard input, clear formatting |
| Paragraph | Alignment, lists (bulleted, numbered, checklist, toggle) and their styles, line spacing, indent, outdent |
| Insert | One list, grouped: Text blocks, Lists, Media, Layout, Advanced, Inline. Includes image, video, audio, file, embed, table, columns, divider, callout, quote, code block, emoji, date, equation, table of contents |
| Document | Undo, redo, import, export, with text labels |

The full function inventory is in `docs/audit-brief.md`. Parity with it is mandatory.

### Top bar order

Left to right: **Undo, Redo** | **Block type** | **Font size** | **B, I, U, S** | **Colour, Highlight** | **Link** | **More text styles** | **Align, Lists, Spacing, Indent** | **Insert** | **Document** | (flexible space) | **AI button**.

The AI button is pinned to the right edge and never moves into "More".

The bar is always one row; it never wraps. When space runs out, items move into "More" in this order, first to last: Document, Spacing, Indent, More text styles, Highlight, Colour, Font size, Align, Lists, Undo/Redo, Link, Insert, Block type, and B, I, U, S last (they stay visible down to a 320 px editor). The AI button never moves into "More".

### Selection bar

Block type dropdown, B, I, U, S, inline code, colour, highlight, link, **Ask AI** (opens the AI takeover on the selection).

### "/" menu

Search field is the typed text itself. Groups: Text blocks, Lists, Media, Layout, Advanced, Inline. Same names as the Insert menu. Arrow keys move, Enter inserts, Esc closes. Empty result shows a clear "No match" state.

### Block menu

Drag handle in the left margin, shown on block hover or focus. Click opens: **Turn into**, **Duplicate**, **Delete**. Drag moves the block, with a drop indicator line.

## Themes

Both themes are driven by tokens. Components never use raw colours.

### Mechanism

- Tokens are CSS variables named `--compose-*`, defined in `src/styles/tokens.css`.
- Each token defaults to the host dashboard's variable where one exists, for example `--compose-bg: var(--background, <fallback>)`. When we integrate, the editor follows the dashboard automatically.
- Dark values apply under the host's dark selector. Assumed to be a `.dark` class (shadcn convention). **Confirm.**
- **Temporary dev toggle:** `src/playground/DevThemeToggle.tsx` flips the theme class for exploration. It is imported only by `/playground` and is deleted at dashboard integration.

### Tokens (proposed)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--compose-bg` | `#f8f8f8` | `#0f0f10` | Page behind the editor |
| `--compose-surface` | `#ffffff` | `#17181a` | Editor card, menus |
| `--compose-surface-2` | `#f8f8f8` | `#1f2023` | Toolbar groups, hover fills |
| `--compose-border` | `#e6e6e6` | `#ffffff1f` | Dividers, outlines |
| `--compose-fg` | `#18181b` | `#f4f4f5` | Primary text and icons |
| `--compose-fg-muted` | `#666666` | `#a1a1aa` | Secondary text |
| `--compose-placeholder` | `#6f6f6f` | `#8b8b93` | Placeholder text |
| `--compose-accent` | `#00a67e` | `#00a67e` | Focus ring, active indicators (non-text) |
| `--compose-accent-solid` | `#007c62` | `#00a67e` | Filled buttons that carry text |
| `--compose-on-accent` | `#ffffff` | `#06231b` | Text on `accent-solid` |
| `--compose-accent-subtle` | `#d0fbe8` | `#0b3b2e` | Active item background |
| `--compose-accent-text` | `#007c62` | `#4fd6ad` | Text on `accent-subtle` |
| `--compose-danger` | `#c4281c` | `#ff6b5e` | Delete, errors |
| `--compose-focus` | `#00a67e` | `#4fd6ad` | Focus ring (2 px, 2 px offset) |
| `--compose-shadow-menu` | `0 8px 24px #0000001f` | `0 8px 24px #00000066` | Menus, floating bars |

Light values come from the existing dashboard design. Where the dashboard's grays failed contrast (grey `#808080` text is about 3.9:1 on white), the editor uses the darker values above. White text on `#00a67e` is about 3.1:1, so text-bearing fills use `accent-solid`. Dark values are proposed and must be reconciled with the dashboard's dark tokens.

### AI beam colours

| Token | Light | Dark |
| --- | --- | --- |
| `--compose-beam-a` | `#00a67e` | `#4fd6ad` |
| `--compose-beam-b` | `#3b82f6` | `#7aa7ff` |
| `--compose-beam-c` | `#a855f7` | `#c08bff` |

Tune once the effect is seen on both backgrounds.

## Typography

Inter throughout.

| Role | Size / weight | Note |
| --- | --- | --- |
| Editor body | 16 px / 400, line height 1.5 | Matches the existing default |
| Heading 1, 2, 3 | 32, 24, 20 px / 600 | Proposed |
| UI label | 14 px / 500 | Menus, dropdowns |
| UI caption | 12 px / 400 | Shortcuts, hints |

## Shape, spacing, controls

- 4 px spacing grid.
- Radius: controls 6 px, menus 8 px, editor card 12 px.
- Control height 32 px on fine pointers. 44 px on coarse pointers (`@media (pointer: coarse)`).
- Menu rows: icon left, label, shortcut right-aligned in muted text.
- Tooltips show the name and shortcut after a 500 ms hover delay, immediately on keyboard focus.
- Selected or active state uses `accent-subtle` background with `accent-text`.

## Content styles (inside the editor)

Both themes. Quote: left rule and muted text. Callout: tinted surface with icon slot. Code block: monospace on `surface-2`. Table: hairline borders, header row on `surface-2`. Divider: 1 px `border`. Link: `accent-text`, underlined. Highlight and text colours must keep 4.5:1 in both themes, so palettes are defined per theme.

## Motion

### Rules
- Animate `transform` and `opacity` only.
- Nothing animates while typing. Never animate nodes the engine owns.
- Reduced motion: replace movement with a plain fade of at most 80 ms, and make the AI beam a static glow.
- Pause the beam when the tab is hidden.

### Timing and easing (proposed)

| Use | Duration | Easing |
| --- | --- | --- |
| Hover, press | 80 to 120 ms | ease-out |
| Menus, popovers open | 160 ms (close 100 ms) | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Panels, toolbar reflow | 200 to 240 ms | same |
| AI takeover enter | 320 ms | same |

### Catalogue

| Moment | Motion |
| --- | --- |
| Menu or dropdown open | Fade and scale 0.98 to 1 from the trigger's edge; closing uses the same curve |
| "/" menu open | Appears at once: typing opens it, and nothing animates on the typing path |
| Tooltip | Fades in; later tooltips along the same toolbar appear at once |
| Selection bar appears | Fade and rise 4 px |
| Toolbar overflow | Items fade as they move to or from "More" |
| Block inserted | Fade and rise 4 px |
| Drag start | Block lifts with shadow, handle highlights |
| Drag over | Drop indicator line slides to the nearest slot |
| Drop | Block settles with a short ease-out |
| AI takeover | See below. Review card rises in as the document fades back; on close the editor returns at once while the beam fades out |

Drag reorder is the only place that may need Motion's layout features. Everything else uses CSS or the Web Animations API.

## AI button and takeover

The AI button is its own control, outside the four categories. It can use every registry command.

It is labelled **Compose with AI** (shortened to "AI" in editors under 480 px; its accessible name stays "Compose with AI"). It looks and moves like the "Tune in Studio" button on https://libraries.dev/beam (MIT): a pill with a wand icon, a colour wash drifting round its rim and sparks from the wand on hover.

While composing there is no box inside the editor: the editor itself is the prompt. The beam (`border-beam`'s default colourful preset, as on that page's prompt card, scaled to the editor) runs round the whole editor's edge, top bar included. The writing area shows only the field, with its placeholder "Ask AI to write or edit…" (same padding, indent and text size as the document, no ring of its own), and round chip buttons. In review the document returns and the review floats over it as a card.

### Flow
1. **Idle.** Button in the top bar, pinned right.
2. **Click.** The whole text area becomes the AI prompt field. A `border-beam` effect wraps the text box. The field takes focus.
3. **Compose.** The user types or speaks. A mic button toggles voice. Esc cancels and restores the document.
4. **Submit.** Enter or the send button. The beam changes to its "working" pattern.
5. **Review.** AI changes appear for **accept** or **reject**, all at once or one at a time. Accepting applies registry commands; rejecting restores.
6. **Done.** The beam fades out, the editor returns to normal, focus returns to the caret.

### States

| State | Visual | Announced to screen readers |
| --- | --- | --- |
| Idle | "Compose with AI" pill with its rim wash; no beam | "Compose with AI" |
| Composing | Beam round the whole editor, caret in field | "AI prompt, type or speak" |
| Listening | Beam plus mic indicator | "Listening" |
| Working | Faster beam, field locked | "AI is working" |
| Review | Beam off, accept and reject controls | "Review AI changes" |
| Error | Danger outline, retry | The error text |

State changes go through a polite live region. The beam is decorative and hidden from assistive tech.

### Rules
- AI edits go through registry commands, never around them.
- The beam appears only in takeover. The button's rim wash rests while the user types, while the takeover is open and in a hidden tab, and holds still under reduced motion.
- Check `border-beam`'s real shipped size, its API (https://libraries.dev/beam) and its reduced-motion behaviour before relying on it.

## Responsive and adaptive

Layout follows the **editor container's** width, not the viewport (container queries or a resize observer).

| Container width | Layout |
| --- | --- |
| 720 px and up | Full top bar with grouped labels |
| 480 to 719 px | Compact: group labels dropped, more items in "More" |
| Under 480 px | Essentials plus "More". The selection bar becomes the primary formatting surface |

Touch: 44 px targets, no hover-only controls. The drag handle is reachable by long-press on touch.

## Accessibility

- Every control is a real `button`, `a` or `input`. Icon-only buttons have an `aria-label`.
- Top bar is a toolbar with roving focus. Menus follow standard menu keyboard behaviour. The "/" menu is a listbox bound to the editor.
- Focus ring is always visible, 2 px, in both themes.
- Text contrast 4.5:1 (3:1 for 24 px and above), UI shapes 3:1, in both themes.
- Colour is never the only signal.
- Works with forced-colours mode.
- All motion respects reduced motion.

## Performance targets (proposed, fix after Step 1 measurements)

- Editor loads only where used. Heavy surfaces load on first use.
- Typing latency p95 at or under 16 ms on a 5,000-word document.
- Interaction to Next Paint at or under 200 ms.
- Animations hold 60 fps on a mid-range laptop.
- Core editor chunk budget set from the Step 1 numbers, then enforced in CI.

## Parity

Every function and visual element in `docs/audit-brief.md` must exist. Track it in `docs/parity.md`. Do not drop a function for being hard to output somewhere; output adapters decide that later.

## Open decisions

1. **AI takeover and existing content.** Default: the document is preserved and hidden while the prompt field is open, and restored on cancel. Confirm, or choose to show the prompt over a dimmed document.
2. **Voice input.** Browser speech recognition, or a transcription service?
3. **Dark tokens.** Real dashboard dark values and the exact dark selector.
4. **Product name.** "Compose" is a working name.
5. **Selection scope for AI.** Does "Ask AI" on a selection act on only that selection? Default: yes.
