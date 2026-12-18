import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { newTopLevel } from "@/editor/extensions/blockMotion";
import { createTestEditor } from "@/editor/testing";

const STYLES = join(process.cwd(), "src/styles");
const sheets = readdirSync(STYLES)
  .filter((f) => f.endsWith(".css"))
  .map((f) => ({
    file: f,
    css: readFileSync(join(STYLES, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""),
  }));

/** Split `a 1s, b 2s` on top-level commas (not inside var()/cubic-bezier()). */
function splitTop(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const ALLOWED = new Set(["transform", "opacity", "none"]);
// The AI button's wash (libraries.dev Pro button) animates filter and background-position: the
// documented motion exception, like border-beam (docs/decisions/005-hardening.md).
const EXCEPTIONS = new Set(["cx-ai-wash-hue", "cx-ai-wash-drift"]);

describe("motion rules (CLAUDE.md hard rule 6, DESIGN.md Motion)", () => {
  it("transitions only name transform or opacity", () => {
    const bad: string[] = [];
    for (const { file, css } of sheets) {
      for (const m of css.matchAll(/(?:^|[;{\s])transition(-property)?\s*:\s*([^;}]+)/g)) {
        for (const part of splitTop(m[2])) {
          const prop = part.split(/\s+/)[0];
          if (m[1]) {
            if (!ALLOWED.has(prop)) bad.push(`${file}: ${part}`);
          } else if (!ALLOWED.has(prop) && !/^\d/.test(prop) && !prop.startsWith("var(")) {
            bad.push(`${file}: ${part}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("keyframes only change transform or opacity", () => {
    const bad: string[] = [];
    for (const { file, css } of sheets) {
      for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^}]*\})*)[^{}]*\}/g)) {
        if (EXCEPTIONS.has(m[1])) continue;
        for (const decl of m[2].matchAll(/([\w-]+)\s*:/g)) {
          if (!ALLOWED.has(decl[1])) bad.push(`${file} @keyframes ${m[1]}: ${decl[1]}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("every sheet with motion has a reduced-motion rule; tokens cap durations at 80 ms", () => {
    for (const { file, css } of sheets) {
      if (/\b(animation|transition)\s*:/.test(css) && file !== "tokens.css") {
        expect(css, file).toMatch(/prefers-reduced-motion:\s*reduce/);
      }
    }
    const base = sheets.find((s) => s.file === "base.css")!.css;
    expect(base).toMatch(/animation-duration:\s*80ms\s*!important/);
    expect(base).not.toMatch(/transition-duration/);
    const tokens = sheets.find((s) => s.file === "tokens.css")!.css;
    const reduced = tokens.slice(tokens.indexOf("prefers-reduced-motion"));
    for (const t of ["hover", "menu-in", "menu-out", "panel", "takeover"]) {
      expect(reduced).toMatch(new RegExp(`--compose-dur-${t}:\\s*80ms`));
    }
  });

  it("Web Animations run only through src/motion (which enforces the same rules)", () => {
    const src = join(process.cwd(), "src");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (
          /\.(ts|tsx)$/.test(e.name) &&
          !p.includes("/motion/") &&
          !e.name.includes(".test.")
        ) {
          if (/\.animate\(/.test(readFileSync(p, "utf8"))) offenders.push(p);
        }
      }
    };
    walk(src);
    expect(offenders).toEqual([]);
  });
});

describe("block motion targets", () => {
  it("finds only new top-level blocks, counting duplicates, and ignores whole-document replacement", () => {
    const editor = createTestEditor("<p>a</p><p>b</p>");
    const before = editor.state.doc;
    editor.commands.setTextSelection(1);
    editor.commands.duplicateBlock();
    expect(newTopLevel(before, editor.state.doc)).toHaveLength(1);
    const prev = editor.state.doc;
    editor.commands.setContent("<p>x</p><p>y</p>");
    expect(newTopLevel(prev, editor.state.doc)).toEqual([]);
    editor.destroy();
  });
});
