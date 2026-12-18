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

## AI button wears border-beam (after Step 12, at the owner's request)

The owner asked for the AI button itself to use `border-beam`. DESIGN.md said the idle button
had no beam; DESIGN.md "AI button and takeover" now says otherwise.

- The button is wrapped in `BorderBeam size="sm"` (the package's button preset), `colorVariant="ocean"`
  like the takeover, with the theme following the `.dark` class.
- `border-beam` now ships with the editor chunk instead of on first use: editor JS 229.4 → 243.1 KB
  gzip (budget 250). The page's first load is unchanged (181.6 KB).
- Its keyframes animate a custom property on the main thread. Left running, CPU per keystroke at
  4× slowdown went 9.1 → 20.8 ms (budget 16). The beam therefore rests from the first key until
  1.2 s after the last (`useTyping`, two renders per burst), and while the takeover is open, and
  pauses in a hidden tab. Measured after: typing p95 4.2 ms (1×) / 6.3 ms (4×), CPU per keystroke
  7.2 / 11.31 ms, INP 128 ms. All within budget.
- Reduced motion: a static glow in the beam tokens instead.
- The motion test excludes `[data-beam]` animations, the documented exception.

The browser tests also exposed a timing bug: an import could merge into the same undo step as an
edit made within 500 ms before it. Import now closes the history group before and after.
