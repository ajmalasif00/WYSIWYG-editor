# CLAUDE.md

Guidance for Claude Code in this repo. Read `DESIGN.md` before touching any UI.

## What we are building

**Compose** (working name): a polished, intuitive, interactive WYSIWYG text editor. It is a general-purpose editor. It is not an email editor. Email, WhatsApp, HTML, Markdown and so on are output targets we adapt to later, so the core must stay output-agnostic.

It replaces an existing Plate-based editor. We reuse none of its code or UI. We must keep every function and visual element of the existing editor (see `docs/audit-brief.md`) and improve the look, the motion and the usability.

The focus is UI and interaction quality. The engine underneath is a means to that.

## Status

Pre-scaffold. Do not build editor features before the step they belong to. Work one step at a time. Each step below has a "Done when". Stop at the end of a step and report before starting the next.

## Decisions already made

- General-purpose editor. No email assumptions anywhere in the core.
- Content is stored as structured JSON (the engine's document format). HTML, Markdown etc. are produced by output adapters, built later.
- Every function in the existing editor ships as a native feature. Nothing is dropped for being hard to send somewhere.
- One command registry defines each function once. Four surfaces read from it: top bar, selection bar, "/" menu, block menu. A contextual table bar appears inside tables.
- Four categories: **Text, Paragraph, Insert, Document**.
- **AI is not a category.** It has its own button and its own takeover mode (see `DESIGN.md`). It can call any registry command, so the registry must be callable programmatically with typed arguments.
- Names are identical on every surface. Menus carry text labels. Icon-only buttons are limited to bold, italic, underline, strikethrough, undo, redo.
- Light and dark mode, both first-class. A temporary dev toggle exists for exploration only. Final theme follows the host dashboard.
- Stack: Next.js (App Router), React, TypeScript, Tailwind, Radix primitives, Lucide icons, Inter. Matches the host dashboard.
- Animation: CSS and Web Animations API first. Motion (`LazyMotion` + `m`) only where needed (drag reorder). `border-beam` for the AI effect.

## Decisions pending

- **Engine: Tiptap v3 (ProseMirror) or Lexical.** Decided in Step 1 by measurement. Default is Tiptap.
- How the AI takeover treats existing content (see "Open decisions" in `DESIGN.md`).
- Voice input approach for the AI takeover.
- Final product name.
- Dark-mode token values from the real dashboard.

## Hard rules

1. **Output-agnostic core.** No email-specific nodes, flags or styling in the core. Output adapters live in `src/adapters/` and are out of scope until asked.
2. **One registry.** Never define a function twice. Surfaces filter the registry; they do not own commands.
3. **Theme only through tokens.** Components use `--compose-*` CSS variables from `src/styles/tokens.css`. No hard-coded colours. No `dark:` one-offs that bypass tokens.
4. **The dev theme toggle lives only in `src/playground/`.** Nothing else may import it. It is deleted at integration.
5. **Performance.** The editor loads only on pages that use it. Heavy parts (emoji picker, table tools, AI panel, import/export, equation) load on first use. In React, never re-render the toolbar on every transaction: read editor state through selectors. Never traverse the document inside a transaction handler.
6. **Motion.** Animate `transform` and `opacity` only. Nothing animates on the typing path. Everything honours `prefers-reduced-motion`. See `DESIGN.md` for timings.
7. **Accessibility.** Real `<button>`, `<a>`, `<input>` + `<label>`. Full keyboard operation. Text contrast 4.5:1 minimum, 3:1 for UI shapes. Focus is always visible.
8. **Adaptive.** Layout reacts to the editor container's width, not the viewport. Anything that does not fit goes into a labelled "More" menu, never behind a scroll arrow.
9. **Ask before adding a dependency.** State size and why. Measure real shipped size, not unpacked size.
10. **Do not guess library APIs.** Read the current docs first (Tiptap, Radix, Motion, `border-beam` at https://libraries.dev/beam).

## Step-by-step plan

### Step 0: Scaffold
- Create the Next.js + TypeScript + Tailwind app. Add ESLint, Prettier, Vitest, Playwright, pnpm.
- Add Radix and Lucide. Load Inter.
- Copy the existing audit into `docs/audit-brief.md`.
- Add a `/playground` route and a bundle-size check script.
- **Done when:** `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm size` all run and pass on an empty playground.

### Step 1: Engine bake-off
- Build the same sample document (headings, lists, a table, an image, links) in Tiptap and in Lexical, in two throwaway branches.
- Measure: shipped bundle size (gzip) of the editor chunk, typing latency on a 5,000-word document, effort to get tables, columns and a drag handle.
- Record the result and the choice in `docs/decisions/001-engine.md`.
- **Done when:** one engine is chosen, with numbers. Default to Tiptap unless Lexical wins clearly and can do tables and columns without heavy custom work.

### Step 2: Tokens and themes
- Write `src/styles/tokens.css` from `DESIGN.md`: all `--compose-*` variables for light and dark, each defaulting to the host dashboard's variables where they exist.
- Build `src/playground/DevThemeToggle.tsx` and a token swatch page.
- **Done when:** the swatch page renders correctly in both themes and every text/background pair meets contrast.

### Step 3: Document model and functions (no UI)
- Implement every function from `docs/audit-brief.md` as nodes, marks or commands in the engine: text styles, blocks, lists and list styles, alignment, spacing, indent, links, tables, media, columns, callout, divider, code, quote, toggle, to-do, equation, table of contents, date, embed, emoji.
- Implement keyboard shortcuts and Markdown typing shortcuts.
- Generate `docs/parity.md`: a checklist of every function with status.
- **Done when:** every function works from code and from keyboard, unit-tested, and `docs/parity.md` shows none missing.

### Step 4: Command registry
- Define the `Command` type: `id`, `label`, `category`, `icon`, `shortcut`, `surfaces`, `group`, `run`, `isActive`, `isEnabled`, and a typed argument schema so AI can call it.
- Register every command once. Add tests that every function in `docs/parity.md` has exactly one registry entry and one name.
- **Done when:** surfaces can be generated from the registry and the same names appear everywhere.

### Step 5: Top bar
- Build the top bar from the registry, with grouping, text labels, and the container-adaptive "More" overflow.
- **Done when:** it fits at every container width from 320 to 1280 px with no scroll arrow, and is fully keyboard operable.

### Step 6: Selection bar
- Floating bar over selected text: block type, bold, italic, underline, strikethrough, inline code, colour, highlight, link, and an "Ask AI" entry.
- **Done when:** it positions correctly near edges and scroll, on mouse and touch.

### Step 7: "/" menu, "+" insert menu, block menu
- "/" menu and Insert menu share one list and one set of names, grouped as in `DESIGN.md`.
- Block menu opens from the drag handle: turn into, duplicate, delete. Drag reorder with drop indicator.
- **Done when:** the same function has the same name on all surfaces, and drag reorder works with keyboard and pointer.

### Step 8: Table bar
- Contextual bar when the cursor is in a table: cell, row, column, delete table.
- **Done when:** every table operation from the audit is reachable from it.

### Step 9: Motion pass
- Implement the motion catalogue in `DESIGN.md`.
- **Done when:** all motion is transform/opacity only, respects reduced motion, and holds 60 fps in a profile on a mid-range laptop.

### Step 10: AI button and takeover
- Build the AI button and the takeover mode with `border-beam`: type or speak, then submit, working, review (accept or reject), per `DESIGN.md`.
- AI calls registry commands; it never edits the document by a side door.
- Check `border-beam`'s real shipped size and reduced-motion behaviour first. Wrap it if it does not honour reduced motion.
- **Done when:** all AI states work in both themes and are announced to screen readers.

### Step 11: Document actions
- Undo, redo, import (HTML, Markdown), export (HTML, PDF, Image, Markdown), with text labels.
- **Done when:** round trips work for the audit's formats.

### Step 12: Hardening
- Accessibility audit, cross-browser pass, narrow-width and touch pass, performance budgets enforced in CI.
- **Done when:** budgets in `DESIGN.md` pass in CI and the parity checklist is 100%.

### Step 13: Output adapters (later, when asked)
- HTML, Markdown, plain text first. Email and WhatsApp when a use case exists. Each adapter decides what it keeps, simplifies or drops. Add an optional supported-targets field to the registry only when the first adapter needs it.

### Step 14: Dashboard integration (later)
- Remove `DevThemeToggle`. Theme comes from the host dashboard. Convert old saved content with a one-time converter if existing content must open.

## Target repo layout

```
src/
  editor/        engine setup, schema, extensions
  registry/      command types and registrations
  surfaces/      topbar, selection, slash, block, table, ai
  motion/        shared timings, easing, helpers
  styles/        tokens.css, base styles
  playground/    dev-only routes and DevThemeToggle
  adapters/      output adapters (later)
docs/
  audit-brief.md  decisions/  parity.md
```

## Commands (available after Step 0)

```
pnpm dev        start the playground
pnpm test       unit tests
pnpm e2e        Playwright
pnpm lint
pnpm typecheck
pnpm size       bundle-size check
```

## Working agreements

- Before each step, restate the step and its "Done when", and list any open decision it needs.
- Small, reviewable changes. One concern per commit.
- Update `docs/parity.md` and the relevant decision record as you go.
- Report measured numbers, not impressions, for size and speed.
- If `DESIGN.md` and this file disagree, stop and ask.
