// Bundle-size check. Run after `next build` (pnpm size does both).
// For each budgeted route, reads the prerendered HTML, collects the JS and CSS it
// loads on first paint, gzips each file (level 9) and compares with size-budget.json.
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const root = process.cwd();
const next = join(root, ".next");
const budget = JSON.parse(readFileSync(join(root, "size-budget.json"), "utf8"));

const kb = (n) => (n / 1024).toFixed(1);
const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length;

function htmlFor(route) {
  const name = route === "/" ? "index" : route.replace(/^\//, "");
  const file = join(next, "server", "app", `${name}.html`);
  if (!existsSync(file))
    throw new Error(`No prerendered HTML for ${route} at ${file}. Run next build first.`);
  return readFileSync(file, "utf8");
}

function assetsIn(html) {
  const js = new Set();
  const css = new Set();
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) js.add(m[1]);
  for (const m of html.matchAll(/<link[^>]+href="([^"]+\.css[^"]*)"/g)) css.add(m[1]);
  const toFile = (src) => join(next, src.replace(/^\/_next\//, "").split("?")[0]);
  return { js: [...js].map(toFile), css: [...css].map(toFile) };
}

let failed = false;
const rows = [];
for (const [route, limits] of Object.entries(budget.routes)) {
  const { js, css } = assetsIn(htmlFor(route));
  const jsSize = js.reduce((s, f) => s + gz(f), 0);
  const cssSize = css.reduce((s, f) => s + gz(f), 0);
  const jsOk = jsSize / 1024 <= limits.js;
  const cssOk = cssSize / 1024 <= limits.css;
  if (!jsOk || !cssOk) failed = true;
  rows.push({
    route,
    "JS gz KB": `${kb(jsSize)} / ${limits.js}${jsOk ? "" : "  OVER"}`,
    "CSS gz KB": `${kb(cssSize)} / ${limits.css}${cssOk ? "" : "  OVER"}`,
    files: js.length + css.length,
  });
}

console.table(rows);
if (failed) {
  console.error("Size budget exceeded.");
  process.exit(1);
}
console.log("Size budgets OK.");
