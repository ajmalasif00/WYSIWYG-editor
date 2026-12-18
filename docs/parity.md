# Parity checklist

Every function the editor must ship, one row each. The `ID` column is the command id in the registry (`src/registry`). `src/registry/registry.test.ts` checks that every ID here has **exactly one** registry entry with the **same name**, and that the registry has nothing this file does not list.

> **Source.** `docs/audit-brief.md` (the existing editor's audit) was not in the repository when this was built. This inventory is derived from `DESIGN.md` ("Categories", "Selection bar", "Block menu", "Table bar", "Document"). When the audit arrives, diff it against this list and add anything missing.

Status key: **Model** = works from code and keyboard with unit tests (Step 3). **Done** = works from code (model, Step 3), the registry (Step 4) and its surfaces, with unit tests. Surfaces: T = top bar, S = selection bar, / = slash and Insert menus, B = block menu, Tb = table bar, AI = callable by AI.

## Text

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `paragraph` | Text | Mod-Alt-0 | | T S / B AI | Model |
| `heading1` | Heading 1 | Mod-Alt-1 | `# ` | T S / B AI | Model |
| `heading2` | Heading 2 | Mod-Alt-2 | `## ` | T S / B AI | Model |
| `heading3` | Heading 3 | Mod-Alt-3 | `### ` | T S / B AI | Model |
| `fontSize` | Font size | | | T AI | Model |
| `bold` | Bold | Mod-B | `**x**` | T S AI | Model |
| `italic` | Italic | Mod-I | `*x*` | T S AI | Model |
| `underline` | Underline | Mod-U | | T S AI | Model |
| `strike` | Strikethrough | Mod-Shift-S | `~~x~~` | T S AI | Model |
| `textColor` | Text colour | | | T S AI | Model |
| `highlight` | Highlight | Mod-Shift-H | `==x==` | T S AI | Model |
| `link` | Link | Mod-K | paste URL on selection | T S AI | Model |
| `inlineCode` | Inline code | Mod-E | `` `x` `` | T S AI | Model |
| `superscript` | Superscript | Mod-. | | T AI | Model |
| `subscript` | Subscript | Mod-, | | T AI | Model |
| `keyboardInput` | Keyboard input | Mod-Shift-K | `[[x]]` | T AI | Model |
| `clearFormatting` | Clear formatting | Mod-\ | | T AI | Model |

## Paragraph

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `alignLeft` | Align left | Mod-Shift-L | | T AI | Model |
| `alignCenter` | Align centre | Mod-Shift-E | | T AI | Model |
| `alignRight` | Align right | Mod-Shift-R | | T AI | Model |
| `alignJustify` | Justify | Mod-Shift-J | | T AI | Model |
| `bulletList` | Bulleted list | Mod-Shift-8 | `- ` or `* ` | T / B AI | Model |
| `numberedList` | Numbered list | Mod-Shift-7 | `1. ` | T / B AI | Model |
| `checklist` | Checklist | Mod-Shift-9 | `[ ] ` | T / B AI | Model |
| `toggleList` | Toggle list | | | T / B AI | Model |
| `listStyle` | List style | | | T AI | Model |
| `lineSpacing` | Line spacing | | | T AI | Model |
| `indent` | Indent | Mod-] (Tab in lists) | | T AI | Model |
| `outdent` | Outdent | Mod-[ (Shift-Tab in lists) | | T AI | Model |

## Insert

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `quote` | Quote | Mod-Shift-B | `> ` | T / B AI | Model |
| `codeBlock` | Code block | Mod-Alt-C | ```` ``` ```` | T / B AI | Model |
| `callout` | Callout | | `!> ` | T / B AI | Model |
| `image` | Image | | | T / AI | Model |
| `video` | Video | | | T / AI | Model |
| `audio` | Audio | | | T / AI | Model |
| `file` | File | | | T / AI | Model |
| `embed` | Embed | | | T / AI | Model |
| `table` | Table | | | T / AI | Model |
| `columns` | Columns | | | T / AI | Model |
| `divider` | Divider | | `---` | T / AI | Model |
| `blockEquation` | Equation | | `$$ ` | T / AI | Model |
| `tableOfContents` | Table of contents | | | T / AI | Model |
| `emoji` | Emoji | | | T / AI | Model |
| `date` | Date | | | T / AI | Model |
| `inlineEquation` | Inline equation | | `$x$` | T / AI | Model |

## Blocks

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `moveBlockUp` | Move up | Mod-Shift-↑ | | B AI | Model |
| `moveBlockDown` | Move down | Mod-Shift-↓ | | B AI | Model |
| `duplicateBlock` | Duplicate | Mod-D | | B AI | Model |
| `deleteBlock` | Delete | | | B AI | Model |
| `calloutStyle` | Callout style | | | B AI | Model |
| `columnCount` | Column count | | | B AI | Model |
| `mediaAlign` | Media alignment | | | B AI | Model |

## Table

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `addRowAbove` | Add row above | | | Tb AI | Model |
| `addRowBelow` | Add row below | | | Tb AI | Model |
| `deleteRow` | Delete row | | | Tb AI | Model |
| `addColumnLeft` | Add column left | | | Tb AI | Model |
| `addColumnRight` | Add column right | | | Tb AI | Model |
| `deleteColumn` | Delete column | | | Tb AI | Model |
| `mergeCells` | Merge cells | | | Tb AI | Model |
| `splitCell` | Split cell | | | Tb AI | Model |
| `toggleHeaderRow` | Header row | | | Tb AI | Model |
| `toggleHeaderColumn` | Header column | | | Tb AI | Model |
| `toggleHeaderCell` | Header cell | | | Tb AI | Model |
| `deleteTable` | Delete table | | | Tb AI | Model |

## Document

| ID | Function | Shortcut | Markdown | Surfaces | Status |
| --- | --- | --- | --- | --- | --- |
| `undo` | Undo | Mod-Z | | T AI | Model |
| `redo` | Redo | Mod-Shift-Z | | T AI | Model |
| `importHtml` | Import HTML | | | T | Model |
| `importMarkdown` | Import Markdown | | | T | Model |
| `exportHtml` | Export HTML | | | T | Model |
| `exportMarkdown` | Export Markdown | | | T | Model |
| `exportPdf` | Export PDF | | | T | Model |
| `exportImage` | Export image | | | T | Model |
