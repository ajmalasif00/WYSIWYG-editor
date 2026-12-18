import "../src/playground/globals.d";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function open(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((t) => localStorage.setItem("compose-dev-theme", t), theme);
  await page.setViewportSize({ width: 1100, height: 820 });
  await page.goto("/playground");
  await page.waitForSelector(".cx-content[contenteditable=true]");
  await page.waitForTimeout(150);
}

const setDoc = (page: Page, html: string) =>
  page.evaluate((h) => window.__composeEditor!.commands.setContent(h), html);
const html = (page: Page) => page.evaluate(() => window.__composeEditor!.getHTML());
const live = (page: Page) => page.locator(".cx-root [aria-live=polite]");
const aiButton = (page: Page) => page.getByRole("button", { name: "Compose with AI", exact: true });

for (const theme of ["light", "dark"] as const) {
  test.describe(`AI takeover (Step 10, ${theme})`, () => {
    test("compose → working → review → accept, announced, one undo step", async ({ page }) => {
      await open(page, theme);
      await setDoc(page, "<p>Alpha beta gamma</p>");
      await expect(page.locator("[data-beam]")).toHaveCount(0); // the beam is the takeover's
      await expect(aiButton(page)).toHaveText("Compose with AI");
      await aiButton(page).click();

      const field = page.getByRole("textbox", { name: "AI prompt" });
      await expect(field).toBeFocused();
      await expect(live(page)).toHaveText("AI prompt, type or speak");
      await expect(page.locator(".cx-content")).toBeHidden(); // document hidden, not destroyed
      // The beam rides the whole editor's edge, not a box inside it.
      await expect(page.locator(".cx-root > .cx-ai-frame [data-beam][data-active]")).toHaveCount(1);
      await expect(page.getByRole("toolbar", { name: "Formatting", exact: true })).toHaveAttribute(
        "inert",
        "",
      );
      await shot(page, `ai-compose-${theme}`);

      await field.fill("bold beta");
      await field.press("Enter");
      await expect(live(page)).toHaveText("AI is working");
      await expect(field).toHaveAttribute("readonly", "");
      await shot(page, `ai-working-${theme}`);

      await expect(live(page)).toHaveText("Review AI changes", { timeout: 5000 });
      await expect(page.locator(".cx-content")).toBeVisible();
      await expect(page.locator(".cx-ai-frame [data-beam][data-active]")).toHaveCount(0); // beam off in review
      expect(await html(page)).toBe("<p>Alpha <strong>beta</strong> gamma</p>");
      await shot(page, `ai-review-${theme}`);

      await page.getByRole("button", { name: /^Accept/ }).click();
      await expect(live(page)).toHaveText("AI changes applied");
      await expect(page.getByRole("region", { name: "AI" })).toHaveCount(0);
      await expect(page.locator(".cx-content")).toBeFocused();
      await expect(page.locator(".cx-content")).toHaveAttribute("contenteditable", "true");
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => html(page)).toBe("<p>Alpha beta gamma</p>");
    });

    test("review one at a time, then reject restores the document", async ({ page }) => {
      await open(page, theme);
      await setDoc(page, "<p>One two</p>");
      await page.getByText("One two").dblclick(); // select "two"
      await page.getByRole("button", { name: "Ask AI" }).click();
      await expect(page.getByText("Acting on the selection")).toBeVisible();
      const field = page.getByRole("textbox", { name: "AI prompt" });
      await field.fill("bold and italic");
      await field.press("Enter");
      await expect(live(page)).toHaveText("Review AI changes", { timeout: 5000 });
      expect(await html(page)).toBe("<p>One <strong><em>two</em></strong></p>");
      await page.getByRole("checkbox", { name: /Bold/ }).uncheck();
      await expect.poll(() => html(page)).toBe("<p>One <em>two</em></p>");
      await expect(page.getByRole("button", { name: "Accept 1 of 2" })).toBeEnabled();
      await page.getByRole("button", { name: "Reject" }).click();
      await expect(live(page)).toHaveText("AI closed, document unchanged");
      expect(await html(page)).toBe("<p>One two</p>");
    });

    test("error state shows the message, announces it, and retry works", async ({ page }) => {
      await open(page, theme);
      await setDoc(page, "<p>Text</p>");
      await aiButton(page).click();
      const field = page.getByRole("textbox", { name: "AI prompt" });
      await field.fill("please fail");
      await field.press("Enter");
      const err = page.locator(".cx-ai-error");
      await expect(err).toContainText("could not complete");
      await expect(live(page)).toContainText("AI error:");
      await expect(field).toHaveAttribute("aria-describedby", /err/);
      await shot(page, `ai-error-${theme}`);
      await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
      await field.fill("make it a heading");
      await page.getByRole("button", { name: "Retry" }).click();
      await expect(live(page)).toHaveText("Review AI changes", { timeout: 5000 });
    });
  });
}

test.describe("AI takeover controls", () => {
  test("Escape cancels while composing and stops while working; document restored", async ({
    page,
  }) => {
    await open(page);
    await setDoc(page, "<p>Keep me</p>");
    await aiButton(page).click();
    const field = page.getByRole("textbox", { name: "AI prompt" });
    await field.fill("bold keep");
    await field.press("Enter");
    await expect(live(page)).toHaveText("AI is working");
    await page.keyboard.press("Escape");
    await expect(live(page)).toHaveText("AI stopped");
    await expect(field).not.toHaveAttribute("readonly", "");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: "AI" })).toHaveCount(0);
    expect(await html(page)).toBe("<p>Keep me</p>");
  });

  test("the AI button closes the takeover; the takeover chunk loads only on use", async ({
    page,
  }) => {
    const chunks: string[] = [];
    page.on("request", (r) => r.url().includes(".js") && chunks.push(r.url()));
    await open(page);
    const before = chunks.length;
    await aiButton(page).click();
    await expect(page.getByRole("textbox", { name: "AI prompt" })).toBeVisible();
    expect(chunks.length).toBeGreaterThan(before);
    await expect(aiButton(page)).toHaveAttribute("aria-pressed", "true");
    await aiButton(page).click();
    await expect(page.getByRole("region", { name: "AI" })).toHaveCount(0);
  });

  test("closing fades the beam out, gives the editor back at once, then unmounts", async ({
    page,
  }) => {
    await open(page);
    await setDoc(page, "<p>Keep me</p>");
    await aiButton(page).click();
    await expect(page.locator(".cx-ai-frame [data-beam][data-active]")).toHaveCount(1);
    await page.getByRole("button", { name: "Cancel" }).click();
    // At once: the document is back and editable, the prompt is gone, the button is released.
    await expect(page.locator(".cx-content")).toBeVisible();
    await expect(page.locator(".cx-content")).toHaveAttribute("contenteditable", "true");
    await expect(page.getByRole("textbox", { name: "AI prompt" })).toHaveCount(0);
    await expect(aiButton(page)).toHaveAttribute("aria-pressed", "false");
    // The beam is still there, fading (inactive), then everything unmounts.
    await expect(page.locator(".cx-ai-frame [data-beam]:not([data-active])")).toHaveCount(1);
    await expect(page.locator(".cx-ai-frame")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "AI" })).toHaveCount(0);
    expect(await html(page)).toBe("<p>Keep me</p>");
  });

  test("the review card rises in and the document fades back", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>Alpha beta gamma</p>");
    await page.evaluate(() => {
      (window as unknown as { __anims: string[] }).__anims = [];
      const orig = Element.prototype.animate;
      Element.prototype.animate = function (frames, opts) {
        (window as unknown as { __anims: string[] }).__anims.push(this.className);
        return orig.call(this, frames, opts);
      };
    });
    await aiButton(page).click();
    const field = page.getByRole("textbox", { name: "AI prompt" });
    await field.fill("bold alpha");
    await field.press("Enter");
    await expect(page.getByRole("heading", { name: "Review AI changes" })).toBeVisible();
    const anims = await page.evaluate(() => (window as unknown as { __anims: string[] }).__anims);
    expect(anims.some((c) => c.includes("cx-ai-panel"))).toBe(true);
    expect(anims.some((c) => c.includes("cx-content"))).toBe(true);
  });

  test("reduced motion: static glow instead of the beam", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await aiButton(page).click();
    await expect(page.getByRole("textbox", { name: "AI prompt" })).toBeVisible();
    await expect(page.locator("[data-beam]")).toHaveCount(0);
    await expect(page.locator(".cx-ai-frame[data-static-glow]")).toHaveCount(1);
    // The button's wash holds its first frame.
    const washAnimating = await aiButton(page).evaluate(
      (el) => getComputedStyle(el, "::before").animationName,
    );
    expect(washAnimating).toBe("none");
  });

  test("the AI button's wash rests while typing and returns after", async ({ page }) => {
    await open(page);
    const btn = aiButton(page);
    await expect(btn).not.toHaveAttribute("data-resting");
    await page.locator(".cx-content").click();
    await page.keyboard.type("abc");
    await expect(btn).toHaveAttribute("data-resting", "");
    await expect(btn).not.toHaveAttribute("data-resting", { timeout: 4000 });
  });

  test("the prompt lines up with the document: same padding, indent and text size", async ({
    page,
  }) => {
    await open(page);
    await setDoc(page, "<p>Hello</p>");
    const at = (sel: string) =>
      page.evaluate((s) => {
        const body = document.querySelector(".cx-body")!.getBoundingClientRect();
        const el = document.querySelector<HTMLElement>(s)!;
        const r = el.getBoundingClientRect();
        return {
          x: Math.round(r.left - body.left),
          y: Math.round(r.top - body.top),
          w: Math.round(r.width),
          size: getComputedStyle(el).fontSize,
        };
      }, sel);
    const doc = await at(".cx-content p");
    await aiButton(page).click();
    await expect(page.getByRole("textbox", { name: "AI prompt" })).toBeFocused();
    await page // let the takeover's scale-in finish before measuring
      .locator(".cx-ai")
      .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect(await at(".cx-ai-field")).toEqual(doc);
    await expect(page.locator(".cx-ai").getByText("Prompt", { exact: true })).toHaveCount(0);
  });

  test("narrow editors shorten the AI button to AI, keeping its name", async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 360, height: 800 }); // after open(), which sets 1100 px
    await expect(aiButton(page)).toBeVisible();
    await expect
      .poll(() => aiButton(page).evaluate((el) => (el as HTMLElement).innerText.trim()))
      .toBe("AI");
  });

  test("the beam pauses when the tab is hidden", async ({ page }) => {
    await open(page);
    await aiButton(page).click();
    await expect(page.locator(".cx-ai-frame [data-beam]")).toHaveCount(1);
    const activeAttr = () =>
      page
        .locator(".cx-ai-frame [data-beam]")
        .evaluate((el) => (el as HTMLElement).getAttribute("data-active") ?? el.className);
    const visible = await activeAttr();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(activeAttr).not.toBe(visible);
  });
});
