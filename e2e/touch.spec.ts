import "../src/playground/globals.d";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Step 12 narrow-width and touch pass (DESIGN.md "Touch": 44 px targets, no hover-only
// controls, the drag handle reachable on touch, long-press opens the block menu).

test.skip(({ browserName }) => browserName === "firefox", "Firefox has no mobile emulation");

async function phone(browser: Browser, width: number) {
  const ctx = await browser.newContext({
    viewport: { width, height: 740 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  await page.goto("/playground");
  await expect(page.locator(".ProseMirror")).toBeVisible();
  return { ctx, page };
}

/** Measure settled UI: menus scale in, and a mid-animation box is smaller than the real one. */
async function small(page: Page): Promise<string[]> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  return page.evaluate(SMALL);
}

/** Visible controls in the editor chrome smaller than 44 × 44 px. */
const SMALL = `(() => {
  const out = [];
  for (const el of document.querySelectorAll(
    '.cx-root button, .cx-root [role="menuitem"], .cx-root [role="option"], .cx-content input[type="checkbox"], [data-radix-popper-content-wrapper] [role="menuitem"]'
  )) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
    if (el.closest(".cx-content") && !el.matches('input')) continue; // in-content widgets (TOC links) are text
    if (r.width < 43.5 || r.height < 43.5)
      out.push((el.getAttribute("aria-label") || el.textContent.trim().slice(0, 20) || el.tagName) + " " + Math.round(r.width) + "x" + Math.round(r.height));
  }
  return out;
})()`;

for (const width of [320, 390]) {
  test(`at ${width} px: no horizontal scroll and every control is a 44 px target`, async ({
    browser,
  }) => {
    const { ctx, page } = await phone(browser, width);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(await small(page)).toEqual([]);

    // Selection bar (the primary formatting surface under 480 px).
    await page.locator(".ProseMirror p").first().tap();
    // The tap's own selection update can land after ours and collapse it, so retry until the
    // range holds.
    await expect(async () => {
      await page.evaluate(() => {
        const ed = window.__composeEditor!;
        const { to } = ed.state.selection;
        ed.chain()
          .focus()
          .setTextSelection({ from: Math.max(1, to - 4), to })
          .run();
      });
      await expect(page.getByRole("toolbar", { name: "Selection formatting" })).toBeVisible({
        timeout: 1000,
      });
    }).toPass();
    expect(await small(page)).toEqual([]);
    await ctx.close();
  });
}

test("the handle follows the caret on touch and opens the block menu; long-press does too", async ({
  browser,
}) => {
  const { ctx, page } = await phone(browser, 390);
  const para = page.locator(".ProseMirror p").nth(1);
  await para.tap();
  const handle = page.getByRole("button", { name: /^Block options/ }).first();
  await expect(handle).toBeVisible();
  // No hover was needed: the handle is visible after a tap alone.
  await handle.tap();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
  expect(await small(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  // Long-press arrives as a contextmenu event on touch devices.
  await para.dispatchEvent("contextmenu", { bubbles: true, cancelable: true });
  await expect(page.getByRole("menu")).toBeVisible();
  await ctx.close();
});
