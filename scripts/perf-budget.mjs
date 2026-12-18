// Runtime performance budgets (Step 12). Run after `next build`; `pnpm perf` does both.
// Starts `next start` (unless BASE_URL is set), then checks the DESIGN.md targets against
// the limits in size-budget.json:
//   editor  – gzip JS the editor adds to /playground once it mounts (decision 001 method)
//   typing  – keystroke latency on a 5,000-word document (Event Timing, input delay +
//             processing), p95 and CPU per keystroke, at 1x and 4x CPU throttle
//   inp     – worst interaction (Event Timing duration) for common clicks, at 4x throttle
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const root = process.cwd();
const budget = JSON.parse(readFileSync(join(root, "size-budget.json"), "utf8")).runtime;
const PORT = 3300;
let BASE = process.env.BASE_URL;
let server;

async function startServer() {
  if (BASE) return;
  BASE = `http://localhost:${PORT}`;
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--port", String(PORT)],
    {
      stdio: process.env.PERF_DEBUG ? "inherit" : "ignore",
      detached: true,
    },
  );
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${BASE}/playground`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("next start did not come up");
}
function stopServer() {
  try {
    if (server) process.kill(-server.pid);
  } catch {}
}

const gzFile = (url) => {
  const rel = new URL(url).pathname.replace(/^\/_next\//, "");
  return gzipSync(readFileSync(join(root, ".next", rel)), { level: 9 }).length;
};

async function editorSize(browser) {
  const page = await browser.newPage();
  const js = new Set();
  page.on("response", (r) => {
    if (r.url().endsWith(".js") && r.url().includes("/_next/")) js.add(r.url());
  });
  const html = await (await fetch(`${BASE}/playground`)).text();
  const firstPaint = new Set(
    [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => new URL(m[1], BASE).href),
  );
  await page.goto(`${BASE}/playground?doc=empty`);
  await page.locator(".ProseMirror").waitFor();
  await page.waitForLoadState("networkidle");
  const added = [...js].filter((u) => !firstPaint.has(u.split("?")[0]) && !firstPaint.has(u));
  const bytes = added.reduce((s, u) => s + gzFile(u), 0);
  await page.close();
  return { kb: +(bytes / 1024).toFixed(1), files: added.length };
}

function bigDoc() {
  const words =
    "the quick brown fox jumps over a lazy dog while compose keeps every keystroke fast".split(" ");
  const blocks = [];
  let n = 0;
  for (let i = 0; n < 5200; i++) {
    if (i % 8 === 0) {
      blocks.push(`<h2>Section ${i / 8 + 1}</h2>`);
      n += 2;
    }
    const len = 40 + (i % 5) * 10;
    blocks.push(
      `<p>${Array.from({ length: len }, (_, k) => words[(i + k) % words.length]).join(" ")}</p>`,
    );
    n += len;
  }
  return blocks.join("");
}

async function withThrottle(page, rate) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  await cdp.send("Performance.enable");
  return cdp;
}

const observeEvents = () => {
  window.__events = [];
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      window.__events.push({
        name: e.name,
        id: e.interactionId,
        start: e.startTime,
        processingEnd: e.processingEnd,
        duration: e.duration,
      });
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
};

async function typing(browser, rate) {
  const page = await browser.newPage();
  await page.goto(`${BASE}/playground`);
  await page.locator(".ProseMirror").waitFor();
  await page.evaluate((html) => window.__composeEditor.commands.setContent(html), bigDoc());
  const words = await page.evaluate(
    () => window.__composeEditor.state.doc.textContent.split(/\s+/).length,
  );
  await page.locator(".ProseMirror p").nth(50).click();
  await page.keyboard.press("End");
  await page.evaluate(observeEvents);
  const cdp = await withThrottle(page, rate);
  const task = async () =>
    (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
  const keys = 220;
  const text = "typing latency check ".repeat(11).slice(0, keys);
  const before = await task();
  for (const ch of text) {
    await page.keyboard.type(ch);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(300);
  const cpuMs = (((await task()) - before) * 1000) / keys;
  // Per keystroke: worst (input delay + processing) among its events. Keystrokes with no
  // entry stayed under the 16 ms reporting threshold.
  const slow = await page.evaluate(() => {
    const byId = new Map();
    for (const e of window.__events)
      if (["keydown", "keypress", "beforeinput", "input", "keyup"].includes(e.name) && e.id)
        byId.set(e.id, Math.max(byId.get(e.id) ?? 0, e.processingEnd - e.start));
    return [...byId.values()];
  });
  const all = [...slow, ...Array(Math.max(0, keys - slow.length)).fill(0)].sort((a, b) => a - b);
  const p95 = all[Math.floor(0.95 * all.length)];
  await page.close();
  return {
    rate,
    words,
    cpuMs: +cpuMs.toFixed(2),
    p95: +p95.toFixed(1),
    over16: slow.filter((d) => d > 16).length,
  };
}

async function inp(browser, rate) {
  const page = await browser.newPage();
  await page.goto(`${BASE}/playground`);
  await page.locator(".ProseMirror").waitFor();
  await page.evaluate(observeEvents);
  await withThrottle(page, rate);
  const bar = page.getByRole("toolbar", { name: "Formatting", exact: true });
  await page.locator(".ProseMirror p").first().click();
  await page.keyboard.press("Shift+End");
  await bar.getByRole("button", { name: "Bold" }).click();
  await bar.getByRole("button", { name: "Italic" }).click();
  for (const name of ["Text", "Paragraph", "Insert"]) {
    const trigger = bar.getByRole("button", { name, exact: true });
    if (await trigger.isVisible()) {
      await trigger.click();
      await page.waitForTimeout(150);
      await page.keyboard.press("Escape");
    }
  }
  await bar.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(400);
  const worst = await page.evaluate(() => {
    const byId = new Map();
    for (const e of window.__events)
      if (e.id) byId.set(e.id, Math.max(byId.get(e.id) ?? 0, e.duration));
    return Math.max(0, ...byId.values());
  });
  await page.close();
  return { rate, worst };
}

let failed = false;
const check = (label, value, limit, unit) => {
  const ok = value <= limit;
  if (!ok) failed = true;
  return {
    check: label,
    measured: `${value} ${unit}`,
    budget: `${limit} ${unit}`,
    ok: ok ? "yes" : "OVER",
  };
};

// CPU throttle rates. Locally 1x and 4x (4x approximates a mid-range laptop on a current dev
// machine). CI runners are already several times slower than a laptop, so CI sets PERF_RATES=1.
const RATES = (process.env.PERF_RATES ?? "1,4").split(",").map(Number);

try {
  await startServer();
  const browser = await chromium.launch();
  const size = await editorSize(browser);
  const rows = [check("Editor JS added (gzip)", size.kb, budget.editorJsKb, "KB")];
  let words = 0;
  for (const rate of RATES) {
    const t = await typing(browser, rate);
    words = t.words;
    rows.push(check(`Typing p95, ${rate}x`, t.p95, budget.typingP95Ms, "ms"));
    rows.push(check(`CPU per keystroke, ${rate}x`, t.cpuMs, budget.typingCpuMs, "ms"));
  }
  const top = Math.max(...RATES);
  const i = await inp(browser, top);
  rows.push(check(`Worst interaction (INP), ${top}x`, Math.round(i.worst), budget.inpMs, "ms"));
  await browser.close();
  console.log(`Typing document: ${words} words. Editor chunks: ${size.files} files.`);
  console.table(rows);
} finally {
  stopServer();
}
if (failed) {
  console.error("Performance budget exceeded.");
  process.exit(1);
}
console.log("Performance budgets OK.");
