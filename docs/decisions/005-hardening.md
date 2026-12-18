# 005: Hardening (Step 12)

Status: accepted, 2026-12-18.

## Performance budgets, enforced in CI

How they are measured: `scripts/perf-budget.mjs` runs against the production build (`next start`), using Playwright and Chromium headless, with the same method as decision 001. The limits live in `size-budget.json` (`runtime`). `pnpm perf` builds and then checks.

| Check | Measured (dev Mac) | Budget | Source |
| --- | --- | --- | --- |
| First-load JS, `/playground` | 181.6 KB gzip | 200 KB | `pnpm size` |
| Editor JS added once it mounts | **243.1 KB gzip** | **250 KB** | see below |
| Typing p95 on 5,115 words, 1× | 5.2 ms | 16 ms | DESIGN.md |
| Typing p95, 4× CPU throttle | 4.8 ms | 16 ms | DESIGN.md |
| CPU per keystroke, 1× / 4× | 7.4 / 9.1 ms | 16 ms | DESIGN.md |
| Worst interaction (INP), 4× | 128 ms | 200 ms | DESIGN.md |

Notes on the method:
- Typing p95 is the input delay plus processing time of each keystroke's events, taken from Event Timing. A keystroke with no entry stayed under the API's 16 ms reporting threshold.
- CI checks at 1× only (`PERF_RATES=1`). A CI runner is already several times slower than a laptop, so a 4× throttle there would measure the runner, not the editor.

### The editor budget moved from 160 KB to 250 KB

Decision 001 set 160 KB from the bake-off. That build was the engine with a sample document: Tiptap and the basic extensions, measured at 144.5 KB. The shipped editor adds the full schema, Radix menus, popovers and tooltips, floating-ui, Lucide icons and our own surfaces.

I attributed the 229.4 KB from source maps of the production build, measured minified:

| Part | Share |
| --- | --- |
| Tiptap and ProseMirror (core, view, model, tables, transform, lists, extensions) | about 60% |
| Our code (`src/`) | about 98 KB min, 14% (about 28 KB gzip) |
| Radix, floating-ui, Lucide | about 110 KB min together |

The table bar now loads on first use (hard rule 5). It saved almost nothing, because its Radix parts are shared with the top bar. No other cut saves much without dropping a mandated library.

The budget is now the measured 229.4 KB plus about 9% headroom. **This is a change to a recorded decision; it needs the owner's sign-off.**

The equation renderer (KaTeX, 75 KB gzip) loads on first use. The budget measures an empty document (`/playground?doc=empty`), so KaTeX is not counted. The sample document has an equation, so it loads KaTeX straight away.

## Accessibility audit

`e2e/a11y.spec.ts` runs axe on the editor at rest, the selection bar, a top-bar menu, the "/" menu, the table bar and the AI takeover. It checks WCAG 2.0, 2.1 and 2.2 at A and AA, in both themes, and once in forced-colours mode. It waits for animations to settle first, because a menu caught mid-fade has blended colours. Contrast passed everywhere on the first run.

Fixed:
- **`aria-expanded` on the editor.** ARIA does not allow it on a `textbox`. The "/" menu now signals that it is open through `aria-controls` and `aria-activedescendant`, plus the announcement.
- **Equations had a label that did not match their visible text (WCAG 2.5.3).** They now have `role="img"` with the spoken label "Equation: …".
- **To-do checkbox was 16 px (WCAG 2.2 target size, 24 px).** It now has a 24 px target that draws a 16 px box, and a 44 px target on touch. The box is drawn with tokens and has a forced-colours style.

One rule is skipped, for one element: "scrollable region must be focusable", on the "/" listbox. That list scrolls with the arrow keys while focus stays in the editor (`aria-activedescendant`), so the rule doesn't apply.

## Cross-browser

Playwright now has three projects: chromium, firefox and webkit. CI runs each browser as its own job.

- **WebKit:** everything passes.
  - **Bug found:** keyboard activation of a top-bar button lost focus to the document. WebKit focuses the editor synchronously inside the command. The focus guard is now armed before the command runs.
  - **Test fix:** End scrolls in Safari on macOS instead of moving the caret.
- **Firefox:** not verified. Playwright's Firefox build (162) fails to start on the development Mac (macOS 27): "Could not find profile folder", even after a reinstall. The CI job runs it on Linux without blocking (`continue-on-error`) until it has passed once.

## Narrow width and touch

`e2e/touch.spec.ts` runs at 320 and 390 px with touch and mobile emulation. It checks:
- no horizontal scroll;
- every control in the chrome, the selection bar and the block menu is at least 44 × 44 px;
- the handle follows the caret after a tap, with no hover;
- long-press opens the block menu.

Fixed: the block-options grip was 32 px wide on touch; it is now 44 px.

Not changed, and needs a decision: at 320 px the top bar wraps to four rows, about 190 px tall. DESIGN.md keeps Block type, B/I/U/S, Link, Insert and AI visible at every width, with text labels on menus. At 44 px touch targets that cannot fit on one row.

## Bug found by the flaky runs

The end-to-end suite had been running against `next dev`. Under parallel load it was flaky. Moving it to a production build (`pnpm build && pnpm start`; `E2E_DEV=1` keeps the dev server) made one real bug reproducible:

**Reopening a menu while it was still closing did nothing.** The trigger reopened it. Then the closing menu's layer saw the same press as "outside" and closed it again. `MenuContent` and `SubMenu` now ignore presses on their own trigger. `e2e/surfaces.spec.ts` has a regression test for this.

The suite then passed 96 out of 96 tests, three runs in a row (chromium and webkit).

## AI button and prompt card follow libraries.dev/beam (after Step 12, at the owner's request)

The owner asked for the AI button to move like the "Tune in Studio" button on
https://libraries.dev/beam, to read "Compose with AI", and for the takeover box to look like that
page's prompt card instead of a box with a thick green ring.

- The "Tune in Studio" button is not a `border-beam` component. It is the site's own Pro button
  recipe: a rim-only wash of seven SVG radial gradients that drift round the pill while a hue cycle
  turns them, plus ten sparks from the wand on hover. It lives in the MIT-licensed repo
  (github.com/Jakubantalik/Libraries.dev, `sites/home/public/assets/playground.css`). The rules
  are copied with attribution into `src/styles/ui.css`. Pill chrome uses new `--compose-ai-*`
  tokens; the wash gradients stay verbatim, as the beam's colours do.
- An interim version had wrapped the button in `BorderBeam size="sm"`. That made `border-beam`
  load with the editor (229.4 → 243.1 KB); it now loads with the takeover again (230.5 KB).
- Motion exception: the wash animates `filter` and `background-position`. It rests from the first
  key until 1.2 s after the last (`useTyping`), while the takeover is open and in a hidden tab, and
  holds its first frame under reduced motion. The keyframes are listed as exceptions in
  `src/motion/motion.test.ts`; the e2e motion test skips `.cx-ai-btn` and `[data-beam]`.
  Measured: typing p95 4.1 ms (1×) / 7.3 ms (4×), CPU per keystroke 6.34 / 12.32 ms, INP 128 ms.
- Prompt: at the owner's request the AI box is not a box inside the editor. While composing,
  `BorderBeam` (the page's defaults, `size="md"`, `colorVariant="colorful"`; 1.96 s composing,
  1.1 s working) is an overlay portalled into `.cx-root`, so it runs round the whole editor and
  nothing remounts. Its colour blobs are sized in px for a ~376 × 148 card, so the `css` prop
  restates the same palette, positions and highlight with sizes as percentages of that card
  (`frameBeamCss`), so the editor reads like the demo card scaled up, and raises the stroke,
  inner-glow and bloom opacities (3.2 / 1.9 / 1.8 dark, 5 / 2.4 / 2.2 light) so it reads at a
  glance. The writing area has no box and no label: the field at the document's padding, indent
  and size (an e2e test checks they match) with no outline (focus shows as the caret),
  36 px round chips (44 px on touch). Speak keeps its text label (icon-only is reserved for
  B I U S, undo, redo). Review floats over the document as a card. Errors outline the editor in
  the danger colour; reduced motion gives a still glow on the editor's edge.

The browser tests also exposed a timing bug: an import could merge into the same undo step as an
edit made within 500 ms before it. Import now closes the history group before and after.

## Motion audit (improve-animations, Emil Kowalski's rules)

- Menus and popovers closed with `ease-in`; they now close with `--compose-ease`, as DESIGN.md's timing table says.
- The "/" menu no longer animates in: typing "/" opens it, and nothing animates on the typing path. Its transform origin no longer matters.
- Tooltips opened without delay (Radix `data-state="instant-open"`) no longer fade in.
- "Compose with AI" has the same press feedback as other buttons (scale 0.96).
- Closing the takeover gives the editor back at once (editable, focused, button released), then keeps the beam mounted for border-beam's own 0.5 s fade-out before unmounting; from review the card fades out over 100 ms. Reduced motion: no wait from compose, 80 ms from review.
- Compose to review: the document fades back in and the review card rises 4 px (WAAPI, nothing written to the engine's DOM).
- Hand-typed durations moved to tokens: `--compose-dur-slide`, `--compose-dur-settle`, `--compose-dur-wash-rest`, `--compose-dur-wash-wake`, `--compose-ease-out`.
- Not changed: the AI button wash animating filter and background-position (the documented exception above).
- Measured after: e2e 112/112 (chromium, webkit), size /playground 181.6/200 KB, editor JS 230.7/250 KB, typing p95 2.1 / 7.7 ms, CPU per keystroke 4.86 / 12.31 ms, INP 144 ms.

## Beam speed

At the owner's request the editor beam travels 10× slower so it stays in the background: 19.6 s a lap while composing (was 1.96 s), 11 s while working (was 1.1 s).

Then 30% faster, also at the owner's request: 15.1 s a lap composing, 8.5 s working.

Then 30% faster again: 11.6 s a lap composing, 6.5 s working.

Then 30% faster again: 8.9 s a lap composing, 5 s working.

Then 30% faster again: 6.8 s a lap composing, 3.8 s working.

Then 30% faster again: 5.2 s a lap composing, 2.9 s working.
