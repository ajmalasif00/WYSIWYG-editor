import { expect, test } from "@playwright/test";

test("swatch page passes contrast in both themes", async ({ page }) => {
  await page.goto("/playground/tokens");
  await page.evaluate(() => localStorage.setItem("compose-dev-theme", "light"));
  await page.reload();
  await expect(page.getByTestId("contrast-summary")).toContainText("pass in the light theme");
  await page.getByRole("button", { name: "Dark theme (dev)" }).click();
  await expect(page.getByTestId("contrast-summary")).toContainText("pass in the dark theme");
  const bg = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--compose-surface").trim(),
  );
  expect(bg).toBe("#17181a");
});
