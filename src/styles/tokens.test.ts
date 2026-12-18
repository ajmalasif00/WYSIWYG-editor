import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRAST_PAIRS, contrast, readTokens } from "./contrast";

const tokens = readTokens(readFileSync(join(__dirname, "tokens.css"), "utf8"));

describe("tokens", () => {
  it("defines every DESIGN.md token in both themes", () => {
    const required = [
      "bg",
      "surface",
      "surface-2",
      "border",
      "fg",
      "fg-muted",
      "placeholder",
      "accent",
      "accent-solid",
      "on-accent",
      "accent-subtle",
      "accent-text",
      "danger",
      "focus",
      "beam-a",
      "beam-b",
      "beam-c",
    ];
    for (const theme of ["light", "dark"] as const)
      for (const t of required) expect(tokens[theme][t], `${theme} ${t}`).toMatch(/^#/);
  });

  for (const theme of ["light", "dark"] as const) {
    describe(`${theme} contrast`, () => {
      for (const { fg, bg, min } of CONTRAST_PAIRS) {
        it(`${fg} on ${bg} ≥ ${min}`, () => {
          const t = tokens[theme];
          const ratio = contrast(t[fg], t[bg], t.surface);
          expect(
            ratio,
            `${theme}: ${fg} ${t[fg]} on ${bg} ${t[bg]} = ${ratio.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(min);
        });
      }
    });
  }
});
