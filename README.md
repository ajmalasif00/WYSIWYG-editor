# Compose

A WYSIWYG text editor for React, built on [Tiptap](https://tiptap.dev) (ProseMirror). "Compose" is a working name.

**[Try the live demo](https://compose-editor.vercel.app/playground)**. No sign-in needed. The AI in the demo is simulated in the browser; it is not a real model.

## What it does

- **Text:** headings, bold, italic, underline, strikethrough, colour, highlight, font size, links, inline code, superscript and subscript.
- **Blocks:** lists, to-dos, quotes, callouts, code, toggles, columns, tables, equations, media, embeds, a table of contents and more.
- **Four ways to reach a command:** the top bar, a bar over selected text, the `/` menu and the block menu. Names are the same in all of them. A table bar appears inside tables.
- **Drag to reorder:** move blocks by their handle, with a pointer or the keyboard.
- **Compose with AI:** write a prompt, then review each suggested change and accept or reject it.
- **Import and export:** import HTML and Markdown; export HTML, Markdown, PDF and image.
- **Light and dark themes,** keyboard operation, reduced-motion support, and a layout that adapts to the editor's own width.

Every function, with its shortcut and Markdown syntax, is listed in [docs/parity.md](docs/parity.md).

## Run it locally

You need Node.js 26 (see [.nvmrc](.nvmrc)) and pnpm.

```bash
git clone https://github.com/ajmalasif00/WYSIWYG-editor.git
cd WYSIWYG-editor
pnpm install
pnpm dev
```

Then open <http://localhost:3000/playground>.

## Use the editor in a page

The editor is not published to npm. Inside this project, load it on the client only:

```tsx
"use client";
import dynamic from "next/dynamic";

const ComposeEditor = dynamic(() => import("@/editor/ComposeEditor"), { ssr: false });

export function Notes() {
  return (
    <ComposeEditor
      label="Notes"
      initialContent="<p>Hello</p>"
      onChange={(doc) => console.log(doc)}
    />
  );
}
```

`onChange` receives the document as structured JSON, shortly after edits settle.

| Prop             | What it does                                                                 |
| ---------------- | ---------------------------------------------------------------------------- |
| `initialContent` | Starting content, as HTML or document JSON                                   |
| `onChange`       | Called with the document JSON after edits settle                             |
| `editable`       | Set to `false` for a read-only document. Default `true`                      |
| `placeholder`    | Text shown when the document is empty                                        |
| `upload`         | Uploads a file and returns its URL. By default files are embedded as data URLs |
| `ai`             | AI provider. Without one, the AI button is hidden                            |
| `label`          | Accessible name of the document                                              |
| `className`      | Extra class for the editor                                                   |
| `toolbarEnd`     | Content for the end of the top bar, before the AI button                     |
| `onReady`        | Called with the Tiptap editor instance                                       |

The editor takes its colours, type and motion timings from the `--compose-*` variables in [src/styles/tokens.css](src/styles/tokens.css).

### Connect a real AI

A provider turns a prompt into a list of editor commands. It never edits the document directly.

```ts
import type { AiProvider } from "@/surfaces/ai/types";

export const ai: AiProvider = {
  async run({ prompt, scope, selectionText, document, tools }, { signal }) {
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, scope, selectionText, document, tools }),
      signal,
    });
    if (!res.ok) throw new Error("The AI request failed.");
    return res.json(); // { calls: [{ command: "bold", reason: "…" }], message?: "…" }
  },
};
```

`/api/ai` is a route you write yourself; keep the model's API key there, on the server. `tools` describes every command the AI may call, as JSON schemas. The demo provider in [src/playground/demoAi.ts](src/playground/demoAi.ts) is a small working example.

## Scripts

| Command          | What it does                                                   |
| ---------------- | -------------------------------------------------------------- |
| `pnpm dev`       | Start the playground                                           |
| `pnpm build`     | Production build                                               |
| `pnpm test`      | Unit tests (Vitest)                                            |
| `pnpm e2e`       | Browser tests (Playwright), including accessibility checks     |
| `pnpm lint`      | ESLint                                                         |
| `pnpm typecheck` | TypeScript                                                     |
| `pnpm format`    | Format with Prettier                                           |
| `pnpm size`      | Build, then check page sizes against the budget                |
| `pnpm perf`      | Build, then check editor size, typing speed and responsiveness |

On every push to `main` and every pull request, GitHub Actions runs the checks and the browser tests in Chromium, Firefox and WebKit.

Before the first `pnpm e2e` or `pnpm perf`, install the test browsers with `pnpm exec playwright install`. The limits are in [size-budget.json](size-budget.json).

## Project layout

```
src/
  app/         Next.js routes
  editor/      the editor component, its extensions, import and export
  registry/    every command, defined once
  surfaces/    top bar, selection bar, menus, table bar, AI
  motion/      shared animation timings and helpers
  styles/      design tokens and styles
  playground/  the demo page
docs/          function list and decision records
e2e/           browser tests
```

To add a command, define it in `src/registry`, then list it in [docs/parity.md](docs/parity.md); a test checks that the two match. Read [DESIGN.md](DESIGN.md) before changing any interface, and [docs/decisions](docs/decisions) for why things are the way they are.

## Known limits

- The function list was derived from the design spec, because the audit of the editor this replaces has not been added yet ([docs/audit-brief.md](docs/audit-brief.md)).
- There are no output adapters for email or WhatsApp yet.

## Credits and licence

The "Compose with AI" button and the beam around the editor are adapted from [Libraries.dev](https://libraries.dev/beam) by Jakub Antalik (MIT).

This project has no licence yet, so all rights are reserved by default.
