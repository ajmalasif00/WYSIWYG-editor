import "../src/playground/globals.d";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  // The PDF export prints from an iframe; record the call instead of opening the dialog.
  await page.addInitScript(() => {
    window.print = () => {
      (window.top as Window & { __printed?: number }).__printed =
        ((window.top as Window & { __printed?: number }).__printed ?? 0) + 1;
    };
  });
  await page.goto("/playground");
  await page.waitForSelector(".cx-content[contenteditable=true]");
  await page.waitForTimeout(150);
}

/** Run a Document action from the top bar, through "More" when the group has overflowed. */
async function documentMenu(page: Page, item: string) {
  const bar = page.getByRole("toolbar", { name: "Formatting", exact: true });
  const direct = bar.getByRole("button", { name: /^Document/ });
  if (await direct.count()) {
    await direct.click();
  } else {
    await bar.getByRole("button", { name: /^More/ }).click();
    await page.getByRole("menuitem", { name: "Document" }).click();
  }
  await page.getByRole("menuitem", { name: new RegExp(`^${item}`) }).click();
}

const json = (page: Page) => page.evaluate(() => JSON.stringify(window.__composeEditor!.getJSON()));

test.describe("Document actions (Step 11)", () => {
  test("Export HTML then Import HTML restores the sample document", async ({ page }) => {
    await open(page);
    const before = await json(page);
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      documentMenu(page, "Export HTML"),
    ]);
    expect(dl.suggestedFilename()).toBe("welcome-to-compose.html");
    const path = await dl.path();
    const html = readFileSync(path, "utf8");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<math"); // equations rendered
    expect(html).toMatch(/--compose-fg:\s*\S/); // tokens resolved
    expect(html).toContain(".cx-content"); // real content styles

    await page.evaluate(() => window.__composeEditor!.commands.setContent("<p>replaced</p>"));
    const chooser = page.waitForEvent("filechooser");
    await documentMenu(page, "Import HTML");
    await (await chooser).setFiles(path);
    await expect.poll(() => json(page)).toBe(before);
    await expect(page.locator(".cx-root [aria-live=polite]")).toContainText(/^Imported /);
    // Import is one undoable step.
    await page.locator(".cx-content").click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator(".cx-content")).toHaveText("replaced");
  });

  test("Export Markdown then Import Markdown restores the sample document", async ({ page }) => {
    await open(page);
    const before = await json(page);
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      documentMenu(page, "Export Markdown"),
    ]);
    expect(dl.suggestedFilename()).toBe("welcome-to-compose.md");
    const path = await dl.path();
    const md = readFileSync(path, "utf8");
    expect(md).toMatch(/^# Welcome to Compose\n/);
    expect(md).toContain("- [x] Checklists track work");
    await page.evaluate(() => window.__composeEditor!.commands.setContent("<p>replaced</p>"));
    const chooser = page.waitForEvent("filechooser");
    await documentMenu(page, "Import Markdown");
    await (await chooser).setFiles(path);
    await expect.poll(() => json(page)).toBe(before);
  });

  test("Export image downloads a PNG of the document", async ({ page }) => {
    await open(page);
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      documentMenu(page, "Export image"),
    ]);
    expect(dl.suggestedFilename()).toBe("welcome-to-compose.png");
    const bytes = readFileSync(await dl.path());
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    expect(width).toBeGreaterThan(600);
    expect(height).toBeGreaterThan(800);
  });

  test("Export PDF prints a clean copy of the document", async ({ page }) => {
    await open(page);
    await documentMenu(page, "Export PDF");
    await expect
      .poll(() => page.evaluate(() => (window as Window & { __printed?: number }).__printed ?? 0))
      .toBe(1);
    const frame = page.frameLocator("iframe[aria-hidden=true]");
    await expect(frame.locator("article.cx-content h1")).toHaveText("Welcome to Compose");
  });
});
