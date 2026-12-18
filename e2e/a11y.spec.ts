import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Step 12 accessibility audit: axe (WCAG 2.2 A/AA) over the editor and each surface,
// in both themes. Contrast is checked by axe on real rendered colours, so this also
// guards the token values.

async function open(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => localStorage.setItem("compose-dev-theme", t), theme);
  await page.goto("/playground");
  await expect(page.locator(".ProseMirror")).toBeVisible();
}

async function audit(page: Page, include = ".cx-root") {
  // Audit settled UI: a surface mid-fade has blended colours that axe would read as low contrast.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  const result = await new AxeBuilder({ page })
    .include(include)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  // The "/" listbox scrolls with the arrow keys while focus stays in the editor
  // (aria-activedescendant), so axe's "scrollable region must be focusable" does not apply to it.
  const violations = result.violations
    .map((v) =>
      v.id === "scrollable-region-focusable"
        ? { ...v, nodes: v.nodes.filter((n) => !String(n.target).includes("-list")) }
        : v,
    )
    .filter((v) => v.nodes.length);
  const summary = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
  expect(summary).toEqual([]);
}

const bar = (page: Page) => page.getByRole("toolbar", { name: "Formatting", exact: true });

for (const theme of ["light", "dark"] as const) {
  test.describe(`accessibility (${theme})`, () => {
    test("editor at rest", async ({ page }) => {
      await open(page, theme);
      await audit(page);
    });

    test("selection bar and an open top-bar menu", async ({ page }) => {
      await open(page, theme);
      await page.locator(".ProseMirror p").first().click();
      await page.keyboard.press("Shift+End");
      await expect(page.getByRole("toolbar", { name: "Selection formatting" })).toBeVisible();
      await audit(page);
      const trigger = bar(page)
        .getByRole("button", { name: /^(Text|More)$/ })
        .first();
      await trigger.click();
      await expect(page.getByRole("menu").first()).toBeVisible();
      await audit(page, "body");
    });

    test("slash menu", async ({ page }) => {
      await open(page, theme);
      await page.locator(".ProseMirror p").last().click();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.type("/");
      await expect(page.getByRole("listbox")).toBeVisible();
      await audit(page, "body");
    });

    test("table bar", async ({ page }) => {
      await open(page, theme);
      await page.locator(".ProseMirror td").first().click();
      await expect(page.getByRole("toolbar", { name: /table/i })).toBeVisible();
      await audit(page);
    });

    test("AI takeover", async ({ page }) => {
      await open(page, theme);
      await page.getByRole("button", { name: "Compose with AI", exact: true }).click();
      await expect(page.getByRole("textbox", { name: /ask ai|prompt/i })).toBeVisible();
      await audit(page);
    });
  });
}

test("forced colours keep controls and focus visible", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "light");
  await page.locator(".ProseMirror p").first().click();
  await page.keyboard.press("Shift+End");
  const bold = bar(page).getByRole("button", { name: "Bold" });
  await bold.focus();
  const outline = await bold.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  await audit(page);
});
