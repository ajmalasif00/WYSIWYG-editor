import { expect, test } from "@playwright/test";

test("playground loads", async ({ page }) => {
  await page.goto("/playground");
  await expect(page.getByRole("heading", { name: "Playground" })).toBeVisible();
});
