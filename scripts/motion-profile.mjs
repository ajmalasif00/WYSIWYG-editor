// Motion frame profile (Step 9). Runs against a production server:
//   pnpm build && pnpm start --port 3200 &  node scripts/motion-profile.mjs
// Measures rAF frame intervals while each catalogue motion plays, at 1x and 4x CPU throttle
// (4x approximates a mid-range laptop against a current dev machine).
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3200";

function stats(deltas) {
  const s = [...deltas].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
  const dropped = deltas.filter((d) => d > 16.7 * 1.5).length;
  return {
    frames: deltas.length,
    p50: +q(0.5).toFixed(1),
    p95: +q(0.95).toFixed(1),
    max: +(s.at(-1) ?? 0).toFixed(1),
    dropped,
    fps: +(1000 / (deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length))).toFixed(0),
  };
}

async function record(page, fn) {
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    window.__rec = true;
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      if (window.__rec) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await fn();
  await page.waitForTimeout(250);
  return page.evaluate(() => {
    window.__rec = false;
    return window.__frames.slice(1);
  });
}

const setDoc = (page, html) =>
  page.evaluate((h) => window.__composeEditor.commands.setContent(h), html);

const scenarios = {
  "Menu open/close (x6)": async (page) => {
    await setDoc(page, "<p>text</p>");
    const btn = page
      .getByRole("toolbar", { name: "Formatting", exact: true })
      .getByRole("button", { name: /^Block type/ });
    return record(page, async () => {
      for (let i = 0; i < 6; i++) {
        await btn.click();
        await page.waitForTimeout(200);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
      }
    });
  },
  "Selection bar appear (x6)": async (page) => {
    await setDoc(page, "<p>select these words please</p>");
    const p = page.locator(".cx-content p");
    return record(page, async () => {
      for (let i = 0; i < 6; i++) {
        await p.dblclick();
        await page.waitForTimeout(220);
        await page.keyboard.press("End");
        await page.waitForTimeout(120);
      }
    });
  },
  "Block inserted (x5)": async (page) => {
    await setDoc(page, "<p>start</p><p></p>");
    await page.locator(".cx-content p").nth(1).click();
    return record(page, async () => {
      for (let i = 0; i < 5; i++) {
        await page.keyboard.type("/divider");
        await page.keyboard.press("Enter");
        await page.waitForTimeout(260);
      }
    });
  },
  "Drag: line slides over 10 slots, drop settles": async (page) => {
    const paras = Array.from({ length: 12 }, (_, i) => `<p>Paragraph number ${i + 1}</p>`).join("");
    await setDoc(page, paras);
    await page.getByText("Paragraph number 1", { exact: true }).hover();
    const g = await page.getByRole("button", { name: /^Block options/ }).boundingBox();
    const boxes = await page
      .locator(".cx-content p")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    return record(page, async () => {
      await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
      await page.mouse.down();
      for (const b of boxes.slice(2))
        await page.mouse.move(b.x + 20, b.y + b.height + 4, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(250);
    });
  },
  "Toolbar overflow (resize 1280 to 420 to 1280)": async (page) => {
    return record(page, async () => {
      for (const w of [1100, 900, 700, 520, 420, 700, 1280]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.waitForTimeout(260);
      }
    });
  },
};

const browser = await chromium.launch();
const results = [];
for (const rate of [1, 4]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(`${BASE}/playground`);
  await page.waitForSelector(".cx-content[contenteditable=true]");
  await page.waitForTimeout(300);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  for (const [name, run] of Object.entries(scenarios)) {
    await page.setViewportSize({ width: 1280, height: 900 });
    const deltas = await run(page);
    results.push({ cpu: `${rate}x`, scenario: name, ...stats(deltas) });
  }
  await page.close();
}
await browser.close();
console.table(results);
console.log(JSON.stringify(results));
