// Dev helper: screenshot the playground. Usage: node scripts/shot.mjs <outDir> [width] [theme] [scenario]
import { chromium } from "@playwright/test";
const [out, width = "1280", theme = "light", scenario = "select"] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: Number(width), height: 900 },
  colorScheme: theme,
});
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem("compose-dev-theme", t), theme);
await page.goto("http://localhost:3400/playground", { waitUntil: "networkidle" });
await page.waitForSelector(".cx-content[contenteditable=true]", { timeout: 30000 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/${scenario}-${width}-${theme}-0.png` });
if (scenario === "select") {
  const p = page.locator(".cx-content > p").first();
  await p.dblclick();
  await page.waitForTimeout(400);
  console.log("float:", await page.locator(".cx-float").count());
}
if (scenario === "slash") {
  await page.locator(".cx-content > p").last().click();
  await page.keyboard.type("/");
  await page.waitForTimeout(400);
}
if (scenario === "hover") {
  const h = page.locator(".cx-content > h2").first();
  await h.hover();
  await page.waitForTimeout(300);
}
if (scenario === "table") {
  await page.locator(".cx-content td").first().click();
  await page.waitForTimeout(400);
}
await page.screenshot({ path: `${out}/${scenario}-${width}-${theme}-1.png` });
console.log(JSON.stringify(errors.slice(0, 10)));
await browser.close();
