import "../src/playground/globals.d";
import { expect, test, type Page } from "@playwright/test";

const MOD = "ControlOrMeta";

async function open(page: Page, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/playground");
  await page.waitForSelector(".cx-content[contenteditable=true]");
  await page.waitForTimeout(150);
}

/** Replace the document with the given HTML through the editor API exposed for tests. */
async function setDoc(page: Page, html: string) {
  await page.evaluate((h) => window.__composeEditor!.commands.setContent(h), html);
}

function focusedLabel(page: Page) {
  return page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? null);
}

async function blockTexts(page: Page) {
  return page
    .locator(".cx-content > *")
    .evaluateAll((els) => els.map((e) => (e.textContent ?? "").trim()));
}

test.describe("Top bar (Step 5)", () => {
  test("fits every container width from 320 to 1280 px with no horizontal scroll", async ({
    page,
  }) => {
    await open(page);
    for (let w = 320; w <= 1280; w += 80) {
      await page.evaluate((width) => {
        const root = document.querySelector<HTMLElement>(".cx-root")!;
        root.style.width = `${width}px`;
        root.style.maxWidth = "none";
      }, w);
      await page.waitForTimeout(60);
      const m = await page.evaluate(() => {
        const bar = document.querySelector<HTMLElement>(".cx-topbar")!;
        return {
          scroll: bar.scrollWidth,
          client: bar.clientWidth,
          overflowX: getComputedStyle(bar).overflowX,
          height: bar.getBoundingClientRect().height,
          row:
            parseFloat(getComputedStyle(bar).minHeight) +
            parseFloat(getComputedStyle(bar).borderBottomWidth),
        };
      });
      expect(m.scroll, `width ${w}`).toBeLessThanOrEqual(m.client + 1);
      // One row: tools never wrap; what does not fit goes into "More".
      expect(m.height, `one row at ${w}`).toBeLessThanOrEqual(m.row + 1);
      for (const name of ["Bold", "Italic", "Underline", "Strikethrough"]) {
        await expect(
          page.locator(".cx-topbar").getByRole("button", { name, exact: true }),
          `${name} at ${w}`,
        ).toBeVisible();
      }
      if (w <= 400)
        await expect(
          page.locator(".cx-topbar").getByRole("button", { name: "More", exact: true }),
        ).toBeVisible();
    }
  });

  test("is fully keyboard operable with roving focus", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>make me bold</p>");
    await page.locator(".cx-content p").dblclick();
    const toolbar = page.getByRole("toolbar", { name: "Formatting", exact: true });
    // Roving focus: arrows move between buttons inside the toolbar.
    await toolbar.getByRole("button", { name: "Bold" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Italic");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Bold");
    await page.keyboard.press("Enter");
    await expect(page.locator(".cx-content strong")).toHaveCount(1);
    // Keyboard activation keeps focus in the toolbar.
    await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Bold");
    // Menus open from the keyboard and Escape returns focus to the trigger.
    // Radix moves roving focus on a timeout, so wait for each move before reading it.
    for (let i = 0; i < 8; i++) {
      const before = await focusedLabel(page);
      if (before?.startsWith("Block type")) break;
      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => focusedLabel(page)).not.toBe(before);
    }
    await expect(page.locator(":focus")).toHaveAttribute("aria-label", /^Block type/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  });
});

test("a menu reopened during its close animation stays open (Step 12 regression)", async ({
  page,
}) => {
  await open(page);
  const more = page
    .getByRole("toolbar", { name: "Formatting", exact: true })
    .getByRole("button", { name: /^More/ });
  await more.click();
  await expect(page.getByRole("menu")).toBeVisible();
  // Pressing elsewhere starts the close animation; reopen before it ends.
  await page.locator(".cx-content p").first().click();
  await more.click({ force: true });
  await expect(page.locator('[role="menu"][data-state="open"]')).toHaveCount(1);
  await page.waitForTimeout(400);
  await expect(page.locator('[role="menu"][data-state="open"]')).toHaveCount(1);
});

test.describe("Selection bar (Step 6)", () => {
  test("appears over selected text with the DESIGN.md set and stays inside the viewport near edges", async ({
    page,
  }) => {
    await open(page, 420);
    await setDoc(page, "<p>left</p><p>a line that ends at the very edge right</p>");
    for (const word of ["left", "right"]) {
      await page.locator(".cx-content p", { hasText: word }).first().getByText(word).dblclick();
      const bar = page.getByRole("toolbar", { name: "Selection formatting" });
      await expect(bar).toBeVisible();
      const box = (await bar.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(420);
      for (const name of [
        "Block type",
        "Bold",
        "Italic",
        "Underline",
        "Strikethrough",
        "Inline code",
        "Colour",
        "Highlight",
        "Link",
      ]) {
        await expect(bar.getByRole("button", { name }).first()).toBeVisible();
      }
    }
  });

  test("applies formatting and follows scroll", async ({ page }) => {
    await open(page);
    await setDoc(
      page,
      "<p>scroll</p>" +
        "<p>filler</p>".repeat(40) +
        "<p>target word</p>" +
        "<p>filler</p>".repeat(20),
    );
    await page.getByText("target word").scrollIntoViewIfNeeded();
    await page.getByText("target word").dblclick();
    const bar = page.getByRole("toolbar", { name: "Selection formatting" });
    await expect(bar).toBeVisible();
    const before = (await bar.boundingBox())!.y;
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(150);
    const after = (await bar.boundingBox())?.y ?? before;
    expect(Math.abs(before - after - 120)).toBeLessThan(30);
    await bar.getByRole("button", { name: "Italic" }).click();
    await expect(page.locator(".cx-content em")).toHaveCount(1);
  });

  test("works with touch", async ({ browser }) => {
    const ctx = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 800 },
    });
    const page = await ctx.newPage();
    await page.goto("/playground");
    await page.waitForSelector(".cx-content[contenteditable=true]");
    await setDoc(page, "<p>touch selection</p>");
    await page.locator(".cx-content p").tap();
    await page.evaluate(() =>
      window.__composeEditor!.commands.setTextSelection({ from: 1, to: 6 }),
    );
    await expect(page.getByRole("toolbar", { name: "Selection formatting" })).toBeVisible();
    await ctx.close();
  });
});

test.describe("/ menu, Insert menu and block menu (Step 7)", () => {
  test("/ opens a searchable list; Enter inserts; Esc closes; empty shows No match", async ({
    page,
  }) => {
    await open(page);
    await setDoc(page, "<p></p>");
    await page.locator(".cx-content p").click();
    await page.keyboard.type("/");
    const list = page.getByRole("listbox", { name: "Insert" });
    await expect(list).toBeVisible();
    await page.keyboard.type("zzqx");
    await expect(list).toContainText("No match");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
    await page.keyboard.type("divi");
    await page.keyboard.press("Enter");
    await expect(page.locator(".cx-content hr")).toHaveCount(1);
    await page.keyboard.type("/");
    await expect(list).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
  });

  test("arrow keys move and the editor points at the active option", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p></p>");
    await page.locator(".cx-content p").click();
    await page.keyboard.type("/");
    await page.keyboard.press("ArrowDown");
    const active = await page.locator(".cx-content").getAttribute("aria-activedescendant");
    await expect(page.locator(`[id="${active}"]`)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`[id="${active}"]`)).toContainText("Heading 1");
    await page.keyboard.press("Enter");
    await expect(page.locator(".cx-content h1")).toHaveCount(1);
  });

  test("the same function has the same name in the / menu and the Insert menu", async ({
    page,
  }) => {
    await open(page);
    await setDoc(page, "<p></p>");
    await page.locator(".cx-content p").click();
    await page.keyboard.type("/");
    const slashNames = await page.getByRole("option").locator(".cx-item-label").allTextContents();
    await page.keyboard.press("Escape");
    await page.locator(".cx-topbar").getByRole("button", { name: "Insert" }).click();
    const insertNames = await page
      .getByRole("menu")
      .getByRole("menuitem")
      .locator(".cx-item-label")
      .allTextContents();
    expect(insertNames).toEqual(slashNames);
  });

  test("block menu: Turn into, Duplicate, Delete; opens with Mod-/", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>first</p><p>second</p>");
    await page.getByText("second").click();
    await page.keyboard.press(`${MOD}+/`);
    const menu = page.getByRole("menu", { name: "Block" });
    await expect(menu).toBeVisible();
    for (const name of ["Turn into", "Move up", "Move down", "Duplicate", "Delete"]) {
      await expect(menu.getByRole("menuitem", { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    await menu.getByRole("menuitem", { name: /^Duplicate/ }).click();
    await expect.poll(() => blockTexts(page)).toEqual(["first", "second", "second"]);
    await page.getByText("first").click();
    await page.keyboard.press(`${MOD}+/`);
    await page.getByRole("menuitem", { name: "Turn into" }).click();
    await page.getByRole("menuitem", { name: /^Heading 2/ }).click();
    await expect(page.locator(".cx-content h2")).toHaveText("first");
  });

  test("drag reorder with the pointer", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>alpha</p><p>bravo</p><p>charlie</p>");
    await page.getByText("alpha").hover();
    const grip = page.getByRole("button", { name: /^Block options/ });
    await expect(grip).toBeVisible();
    const target = page.getByText("charlie");
    const box = (await target.boundingBox())!;
    const g = (await grip.boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 10, box.y + box.height + 6, { steps: 12 });
    await page.mouse.up();
    await expect.poll(() => blockTexts(page)).toEqual(["bravo", "charlie", "alpha"]);
  });

  test("drag reorder with the keyboard", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>alpha</p><p>bravo</p>");
    await page.getByText("bravo").click();
    await page.keyboard.press(`${MOD}+Shift+ArrowUp`);
    await expect.poll(() => blockTexts(page)).toEqual(["bravo", "alpha"]);
    await page.keyboard.press(`${MOD}+Shift+ArrowDown`);
    await expect.poll(() => blockTexts(page)).toEqual(["alpha", "bravo"]);
  });
});

test.describe("Table bar (Step 8)", () => {
  test("appears in a table and reaches every table operation", async ({ page }) => {
    await open(page);
    await setDoc(
      page,
      "<table><tbody><tr><th><p>a</p></th><th><p>b</p></th></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></tbody></table>",
    );
    await page.locator(".cx-content td").first().click();
    const bar = page.getByRole("toolbar", { name: "Table" });
    await expect(bar).toBeVisible();
    const expected: Record<string, string[]> = {
      Row: ["Add row above", "Add row below", "Delete row"],
      Column: ["Add column left", "Add column right", "Delete column"],
      Cell: ["Merge cells", "Split cell"],
      Header: ["Header row", "Header column", "Header cell"],
    };
    for (const [group, names] of Object.entries(expected)) {
      await bar.getByRole("button", { name: group }).click();
      const items = await page
        .getByRole("menu", { name: group })
        .getByRole("menuitem")
        .locator(".cx-item-label")
        .allTextContents();
      expect(items).toEqual(names);
      await page.keyboard.press("Escape");
    }
    await expect(bar.getByRole("button", { name: "Delete table" })).toBeVisible();
    await bar.getByRole("button", { name: "Row" }).click();
    await page.getByRole("menuitem", { name: /^Add row below/ }).click();
    await expect(page.locator(".cx-content tr")).toHaveCount(3);
    await bar.getByRole("button", { name: "Delete table" }).click();
    await expect(page.locator(".cx-content table")).toHaveCount(0);
  });
});
