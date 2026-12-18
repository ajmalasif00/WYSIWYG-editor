# Parity checklist

Every function the editor must ship, one row each. The `ID` column is the command id in the registry (`src/registry`). `src/registry/registry.test.ts` checks that every ID here has **exactly one** registry entry with the **same name**, and that the registry has nothing this file does not list.

> **Source.** `docs/audit-brief.md` (the existing editor's audit) was not in the repository when this was built. This inventory is derived from `DESIGN.md` ("Categories", "Selection bar", "Block menu", "Table bar", "Document"). When the audit arrives, diff it against this list and add anything missing.

Status key: **Model** = works from code and keyboard with unit tests (Step 3). **Done** = works from code (model, Step 3), the registry (Step 4) and its surfaces (Steps 5–8), with unit and end-to-end tests. **Stub** = registered and reachable from its surface, implementation arrives in the step named. Step 12 re-checked every row through the accessibility, cross-browser (Chromium, WebKit) and touch suites; see `docs/decisions/005-hardening.md`. Surfaces: T = top bar, S = selection bar, / = slash and Insert menus, B = block menu, Tb = table bar, AI = callable by AI.

## Text

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `paragraph` | Text | Mod-Alt-0 | | T S / B AI | Done |
| `heading1` | Heading 1 | Mod-Alt-1 | `# ` | T S / B AI | Done |
| `heading2` | Heading 2 | Mod-Alt-2 | `## ` | T S / B AI | Done |
| `heading3` | Heading 3 | Mod-Alt-3 | `### ` | T S / B AI | Done |
| `fontSize` | Font size | | | T AI | Done |
| `bold` | Bold | Mod-B | `**x**` | T S AI | Done |
| `italic` | Italic | Mod-I | `*x*` | T S AI | Done |
| `underline` | Underline | Mod-U | | T S AI | Done |
| `strike` | Strikethrough | Mod-Shift-S | `~~x~~` | T S AI | Done |
| `textColor` | Text colour | | | T S AI | Done |
| `highlight` | Highlight | Mod-Shift-H | `==x==` | T S AI | Done |
| `link` | Link | Mod-K | paste URL on selection | T S AI | Done |
| `inlineCode` | Inline code | Mod-E | `` `x` `` | T S AI | Done |
| `superscript` | Superscript | Mod-. | | T AI | Done |
| `subscript` | Subscript | Mod-, | | T AI | Done |
| `keyboardInput` | Keyboard input | Mod-Shift-K | `[[x]]` | T AI | Done |
| `clearFormatting` | Clear formatting | Mod-\ | | T AI | Done |

## Paragraph

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `alignLeft` | Align left | Mod-Shift-L | | T AI | Done |
| `alignCenter` | Align centre | Mod-Shift-E | | T AI | Done |
| `alignRight` | Align right | Mod-Shift-R | | T AI | Done |
| `alignJustify` | Justify | Mod-Shift-J | | T AI | Done |
| `bulletList` | Bulleted list | Mod-Shift-8 | `- ` or `* ` | T / B AI | Done |
| `numberedList` | Numbered list | Mod-Shift-7 | `1. ` | T / B AI | Done |
| `checklist` | Checklist | Mod-Shift-9 | `[ ] ` | T / B AI | Done |
| `toggleList` | Toggle list | | | T / B AI | Done |
| `listStyle` | List style | | | T AI | Done |
| `lineSpacing` | Line spacing | | | T AI | Done |
| `indent` | Indent | Mod-] (Tab in lists) | | T AI | Done |
| `outdent` | Outdent | Mod-[ (Shift-Tab in lists) | | T AI | Done |

## Insert

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `quote` | Quote | Mod-Shift-B | `> ` | T / B AI | Done |
| `codeBlock` | Code block | Mod-Alt-C | ```` ``` ```` | T / B AI | Done |
| `callout` | Callout | | `!> ` | T / B AI | Done |
| `image` | Image | | | T / AI | Done |
| `video` | Video | | | T / AI | Done |
| `audio` | Audio | | | T / AI | Done |
| `file` | File | | | T / AI | Done |
| `embed` | Embed | | | T / AI | Done |
| `table` | Table | | | T / AI | Done |
| `columns` | Columns | | | T / AI | Done |
| `divider` | Divider | | `---` | T / AI | Done |
| `blockEquation` | Equation | | `$$ ` | T / AI | Done |
| `tableOfContents` | Table of contents | | | T / AI | Done |
| `emoji` | Emoji | | | T / AI | Done |
| `date` | Date | | | T / AI | Done |
| `inlineEquation` | Inline equation | | `$x$` | T / AI | Done |

## Blocks

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `moveBlockUp` | Move up | Mod-Shift-↑ | | B AI | Done |
| `moveBlockDown` | Move down | Mod-Shift-↓ | | B AI | Done |
| `duplicateBlock` | Duplicate | Mod-D | | B AI | Done |
| `deleteBlock` | Delete | | | B AI | Done |
| `calloutStyle` | Callout style | | | B AI | Done |
| `columnCount` | Column count | | | B AI | Done |
| `mediaAlign` | Media alignment | | | B AI | Done |

## Table

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `addRowAbove` | Add row above | | | Tb AI | Done |
| `addRowBelow` | Add row below | | | Tb AI | Done |
| `deleteRow` | Delete row | | | Tb AI | Done |
| `addColumnLeft` | Add column left | | | Tb AI | Done |
| `addColumnRight` | Add column right | | | Tb AI | Done |
| `deleteColumn` | Delete column | | | Tb AI | Done |
| `mergeCells` | Merge cells | | | Tb AI | Done |
| `splitCell` | Split cell | | | Tb AI | Done |
| `toggleHeaderRow` | Header row | | | Tb AI | Done |
| `toggleHeaderColumn` | Header column | | | Tb AI | Done |
| `toggleHeaderCell` | Header cell | | | Tb AI | Done |
| `deleteTable` | Delete table | | | Tb AI | Done |

## Document

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `undo` | Undo | Mod-Z | | T AI | Done |
| `redo` | Redo | Mod-Shift-Z | | T AI | Done |
| `importHtml` | Import HTML | | | T | Done |
| `importMarkdown` | Import Markdown | | | T | Done |
| `exportHtml` | Export HTML | | | T | Done |
| `exportMarkdown` | Export Markdown | | | T | Done |
| `exportPdf` | Export PDF | | | T | Done |
| `exportImage` | Export image | | | T | Done |

## AI targeting

No surface: people select and type directly. The AI uses these to aim other commands and to write text (Step 10).

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `selectText` | Select text | | | AI | Done |
| `insertText` | Write text | | | AI | Done |
