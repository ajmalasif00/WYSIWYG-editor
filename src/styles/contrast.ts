/** WCAG 2.x contrast helpers. Pure, used by tests and the playground swatch page. */

export type RGBA = [number, number, number, number];

export function parseHex(hex: string): RGBA {
  const h = hex.replace("#", "");
  const full = h.length === 3 || h.length === 4 ? [...h].map((c) => c + c).join("") : h;
  const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), full.length === 8 ? n(6) / 255 : 1];
}

/** Composite a translucent colour over an opaque one. */
export function over(top: RGBA, bottom: RGBA): RGBA {
  const a = top[3];
  return [0, 1, 2].map((i) => Math.round(top[i] * a + bottom[i] * (1 - a))).concat(1) as RGBA;
}

function luminance([r, g, b]: RGBA): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(fg: string, bg: string, base = "#ffffff"): number {
  const b = over(parseHex(bg), parseHex(base));
  const f = over(parseHex(fg), b);
  const [l1, l2] = [luminance(f), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export type Theme = "light" | "dark";

/**
 * Text/background pairs that must meet contrast. `min` is 4.5 for text,
 * 3 for non-text UI shapes. `[fg, bg]` are token names without the prefix.
 */
export const CONTRAST_PAIRS: { fg: string; bg: string; min: number }[] = [
  ...["surface", "surface-2", "bg"].flatMap((bg) => [
    { fg: "fg", bg, min: 4.5 },
    { fg: "fg-muted", bg, min: 4.5 },
    { fg: "placeholder", bg, min: 4.5 },
    { fg: "danger", bg, min: 4.5 },
    { fg: "accent-text", bg, min: 4.5 },
    { fg: "focus", bg, min: 3 },
  ]),
  { fg: "accent", bg: "surface", min: 3 },
  { fg: "on-accent", bg: "accent-solid", min: 4.5 },
  { fg: "accent-text", bg: "accent-subtle", min: 4.5 },
  { fg: "fg", bg: "accent-subtle", min: 4.5 },
  { fg: "danger", bg: "danger-subtle", min: 4.5 },
  { fg: "fg", bg: "selection", min: 4.5 },
  ...["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"].flatMap((c) => [
    { fg: `text-${c}`, bg: "surface", min: 4.5 },
    { fg: "fg", bg: `hl-${c}`, min: 4.5 },
  ]),
  ...["info", "success", "warning", "danger"].map((c) => ({
    fg: "fg",
    bg: `callout-${c}`,
    min: 4.5,
  })),
];

/** Extract the fallback hex value of each --compose-* colour token per theme from tokens.css source. */
export function readTokens(css: string): Record<Theme, Record<string, string>> {
  const block = (sel: RegExp) => css.match(sel)?.[1] ?? "";
  const parse = (src: string) => {
    const out: Record<string, string> = {};
    for (const m of src.matchAll(/--compose-([\w-]+):\s*([^;]+);/g)) {
      const hex = m[2].match(/#[0-9a-fA-F]{3,8}\b/);
      if (hex && !m[2].includes("px ")) out[m[1]] = hex[0];
    }
    return out;
  };
  const light = parse(block(/:root\s*{([^}]*)}/));
  return { light, dark: { ...light, ...parse(block(/\.dark\s*{([^}]*)}/)) } };
}
