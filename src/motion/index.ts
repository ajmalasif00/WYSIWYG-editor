/**
 * Shared motion: timings, easing and Web Animations helpers (DESIGN.md "Motion").
 *
 * Rules enforced here: transform and opacity only; reduced motion becomes a plain fade of at
 * most 80 ms. WAAPI is used for engine-owned nodes because it never writes to the DOM (no style
 * or class mutations), so ProseMirror's DOM observer never sees the animation.
 */

/** Mirrors the `--compose-dur-*` and `--compose-ease` tokens (src/styles/tokens.css). */
export const DUR = {
  hover: 100,
  menuIn: 160,
  menuOut: 100,
  panel: 220,
  takeover: 320,
  slide: 120,
  settle: 180,
  /** border-beam's own fade-out when `active` turns false (beam-fade-out 0.5s). */
  beamFade: 500,
  reduced: 80,
} as const;

export const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
/** Mirrors `--compose-ease-out`. */
export const EASE_OUT = "cubic-bezier(0.2, 0, 0, 1)";

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Frame = { opacity?: number; transform?: string };

/**
 * Play a transform/opacity animation. Under reduced motion only the opacity part runs, as a
 * linear fade of at most 80 ms. Returns null when nothing ran (no WAAPI, e.g. jsdom).
 */
export function play(
  el: Element,
  frames: Frame[],
  opts: { duration: number; easing?: string; delay?: number },
): Animation | null {
  if (typeof (el as HTMLElement).animate !== "function") return null;
  if (prefersReducedMotion()) {
    const fades = frames.map((f) => ({ opacity: f.opacity ?? 1 }));
    if (fades.every((f) => f.opacity === 1)) return null;
    return el.animate(fades, { duration: Math.min(DUR.reduced, opts.duration), easing: "linear" });
  }
  return el.animate(frames, {
    duration: opts.duration,
    easing: opts.easing ?? EASE,
    delay: opts.delay ?? 0,
  });
}

/** Catalogue: "Block inserted: fade and rise 4 px". */
export const riseIn = (el: Element) =>
  play(
    el,
    [
      { opacity: 0, transform: "translateY(4px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: DUR.panel },
  );

/** Catalogue: "Drop: block settles with a short ease-out". */
export const settle = (el: Element) =>
  play(
    el,
    [
      { opacity: 0.6, transform: "translateY(-3px) scale(1.01)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: DUR.settle, easing: EASE_OUT },
  );

/** Catalogue: "Panels: fade in" (the document returning after the AI takeover). */
export const fadeIn = (el: Element, duration: number = DUR.panel) =>
  play(el, [{ opacity: 0 }, { opacity: 1 }], { duration });
