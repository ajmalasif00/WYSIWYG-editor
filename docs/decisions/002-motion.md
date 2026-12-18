# 002 · Motion pass (Step 9)

Date: 2026-12-18

## What ships

| Catalogue moment | Implementation |
| --- | --- |
| Menu or dropdown open | CSS keyframes on Radix `data-state`: fade + scale 0.98→1, `transform-origin` from Radix's trigger-edge variable. 160 ms in, 100 ms out. |
| Selection bar appears | CSS keyframes: fade + rise 4 px (drops 4 px when placed below). |
| Toolbar overflow | Groups returning from "More" fade in; the "More" trigger fades in when it appears. |
| Block inserted | WAAPI fade + rise 4 px, 220 ms, armed only by surface commands that create blocks (Insert groups except Inline, Duplicate). Typing and Markdown shortcuts never arm it. |
| Drag start | Source block dims through a ProseMirror node decoration; the grip highlights; the drag image has the lift shadow. |
| Drag over | Own drop line (`BlockMotion` extension) that slides between slots by `transform` (120 ms). ProseMirror's dropcursor is off because it jumps by rewriting `top`/`left`. Same targeting rules (`posAtCoords` + `dropPoint`, `disableDropCursor`). |
| Drop | WAAPI settle: 180 ms ease-out from `translateY(-3px) scale(1.01)`, opacity 0.6. |
| Hover/press | Hover wash is a pseudo-element fading by opacity (100 ms); press scales to 0.96. |

All motion helpers live in `src/motion/`. Durations mirror the `--compose-dur-*` tokens.

## Rule conflict and how it is resolved

`DESIGN.md` says "Never animate nodes the engine owns", and its catalogue asks for "Block inserted" and "Drop settles", which are engine-owned nodes. Resolution: those two use the Web Animations API only. WAAPI writes nothing to the DOM (no `style`, no class), so ProseMirror's DOM observer never sees it and the document is never re-rendered by motion. Nothing on the typing path animates (e2e: `typing never animates`). Flag for review.

## Reduced motion

- Every `--compose-dur-*` token becomes 80 ms under `prefers-reduced-motion: reduce`.
- Movement rules switch to fades: menus, selection bar and groups use an 80 ms linear fade; the press scale and drop-line slide are removed; the toggle chevron no longer rotates in motion.
- WAAPI helpers drop the transform part and fade for at most 80 ms.
- Bug fixed on the way: the universal reduced-motion rule set `transition-duration: 80ms !important` on every element. Because `transition-property` defaults to `all`, that made every property of every element (outline, colours) transition. It now caps animations only.

## Guards

- `src/motion/motion.test.ts`: every CSS `transition` and `@keyframes` names only transform/opacity; each sheet with motion has a reduced-motion rule; tokens cap at 80 ms; `.animate(` appears only in `src/motion/`. Verified to fail on an injected `background-color` transition and a `width` keyframe.
- `e2e/motion.spec.ts`: running animations touch only transform/opacity; typing starts none; insert and drop animate; reduced motion produces opacity-only animations of ≤ 80 ms.

## Frame profile

`node scripts/motion-profile.mjs` against `pnpm build && pnpm start` (headless Chromium, this machine, rAF intervals; "dropped" = frame > 25 ms):

| CPU | Scenario | Frames | p50 ms | p95 ms | Max ms | Dropped | FPS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1x | Menu open/close ×6 | 160 | 16.7 | 16.8 | 50.0 | 1 | 59 |
| 1x | Selection bar appear ×6 | 321 | 16.7 | 16.8 | 16.8 | 0 | 60 |
| 1x | Block inserted ×5 | 103 | 16.7 | 16.7 | 16.8 | 0 | 60 |
| 1x | Drag over 10 slots + drop | 33 | 16.7 | 16.7 | 16.7 | 0 | 60 |
| 1x | Toolbar overflow resize | 255 | 16.7 | 16.7 | 16.8 | 0 | 60 |
| 4x | Menu open/close ×6 | 166 | 16.7 | 16.7 | 66.7 | 1 | 59 |
| 4x | Selection bar appear ×6 | 329 | 16.7 | 16.8 | 33.3 | 4 | 59 |
| 4x | Block inserted ×5 | 127 | 16.7 | 16.8 | 33.2 | 1 | 60 |
| 4x | Drag over 10 slots + drop | 36 | 16.7 | 16.8 | 16.8 | 0 | 60 |
| 4x | Toolbar overflow resize | 261 | 16.7 | 16.7 | 16.8 | 0 | 60 |

The single long frame in "Menu open/close" is the first open (menus mount on demand). 4x CPU throttle stands in for a mid-range laptop; confirm on real hardware in Step 12.
