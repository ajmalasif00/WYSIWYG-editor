import "../src/playground/globals.d";
import { expect, test, type Page } from "@playwright/test";

const MOD = "ControlOrMeta";

declare global {
  interface Window {
    __anims?: { target: string; props: string[]; duration: number }[];
  }
}

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Record every Web Animation started, with the properties it touches.
  await page.addInitScript(() => {
    window.__anims = [];
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (frames, opts) {
      const list = Array.isArray(frames) ? frames : [];
      const props = [
        ...new Set(
          list.flatMap((f) =>
            Object.keys(f).filter((k) => !["offset", "easing", "composite"].includes(k)),
          ),
        ),
      ];
      const duration = typeof opts === "number" ? opts : Number(opts?.duration ?? 0);
      window.__anims!.push({ target: this.tagName.toLowerCase(), props, duration });
      return orig.call(this, frames, opts);
    };
  });
  await page.goto("/playground");
  await page.waitForSelector(".cx-content[contenteditable=true]");
  await page.waitForTimeout(150);
}

const setDoc = (page: Page, html: string) =>
  page.evaluate((h) => window.__composeEditor!.commands.setContent(h), html);

/** Properties touched by every running CSS animation and transition on the page. */
function runningProps(page: Page) {
  return page.evaluate(() =>
    document
      .getAnimations()
      // The AI decoration (takeover beam, AI button wash) is the documented exception: decision 005.
      .filter((a) => {
        const t = (a.effect as KeyframeEffect | null)?.target;
        return !(t instanceof Element && t.closest("[data-beam], .cx-ai-btn"));
      })
      .map((a) => {
        const effect = a.effect as KeyframeEffect | null;
        const frames = effect?.getKeyframes() ?? [];
        const props = [...new Set(frames.flatMap((f) => Object.keys(f)))].filter(
          (k) => !["offset", "computedOffset", "easing", "composite"].includes(k),
        );
        const name =
          a instanceof CSSAnimation
            ? a.animationName
            : a instanceof CSSTransition
              ? a.transitionProperty
              : "waapi";
        return { name, props, duration: Number(effect?.getTiming().duration ?? 0) };
      }),
  );
}

test.describe("Motion (Step 9)", () => {
  test("typing / opens its menu at once, with no entrance animation", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p></p>");
    await page.locator(".cx-content p").click();
    await page.keyboard.type("/");
    const list = page.getByRole("listbox", { name: "Insert" });
    await expect(list).toBeVisible();
    expect(await list.evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(await list.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });

  test("menus close with the menu curve, not ease-in", async ({ page }) => {
    await open(page);
    const timing = await page.evaluate(() => {
      const el = document.createElement("div");
      el.className = "cx-menu";
      el.dataset.state = "closed";
      document.querySelector(".cx-root")!.appendChild(el);
      const t = getComputedStyle(el).animationTimingFunction;
      el.remove();
      return t;
    });
    expect(timing).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
  });

  test("tooltips after the first open at once along the toolbar", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Bold", exact: true }).hover();
    await expect(page.locator(".cx-tip")).toBeVisible();
    // Glide across (a jump would skip Bold's pointerleave, which Radix needs).
    const box = (await page.getByRole("button", { name: "Italic", exact: true }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
    const tip = page.locator('.cx-tip[data-state="instant-open"]');
    await expect(tip).toBeVisible();
    expect(await tip.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });

  test("menus, selection bar and toolbar only animate transform and opacity", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>select these words</p>");
    await page.locator(".cx-content p").dblclick();
    await expect(page.getByRole("toolbar", { name: "Selection formatting" })).toBeVisible();
    const seen = await runningProps(page);
    await page.keyboard.press("ArrowRight"); // collapses the selection (End scrolls in Safari on macOS)
    await expect(page.getByRole("toolbar", { name: "Selection formatting" })).toHaveCount(0);
    await page
      .getByRole("toolbar", { name: "Formatting", exact: true })
      .getByRole("button", { name: /^Block type/ })
      .click();
    await expect(page.getByRole("menu")).toBeVisible();
    seen.push(...(await runningProps(page)));
    expect(seen.length).toBeGreaterThan(0);
    for (const a of seen) {
      expect(
        a.props.every((p) => p === "transform" || p === "opacity" || p === "transformOrigin"),
        JSON.stringify(a),
      ).toBe(true);
    }
  });

  test("typing never animates", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p></p>");
    await page.locator(".cx-content p").click();
    await page.evaluate(() => (window.__anims = []));
    await page.keyboard.type("Typing must stay still. ", { delay: 10 });
    await page.keyboard.press("Enter");
    await page.keyboard.type("## A heading by markdown", { delay: 10 });
    const inContent = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => (a.effect as KeyframeEffect)?.target?.closest(".cx-content")).length,
    );
    expect(inContent).toBe(0);
    expect(await page.evaluate(() => window.__anims)).toEqual([]);
  });

  test("a block inserted from a surface fades and rises in", async ({ page }) => {
    await open(page);
    await setDoc(page, "<p>one</p><p></p>");
    await page.locator(".cx-content p").nth(1).click();
    await page.evaluate(() => (window.__anims = []));
    await page.keyboard.type("/divider");
    await page.keyboard.press("Enter");
    await expect(page.locator(".cx-content hr")).toHaveCount(1);
    const anims = await page.evaluate(() => window.__anims!);
    expect(anims).toContainEqual({ target: "hr", props: ["opacity", "transform"], duration: 220 });
  });

  test("drag: the source dims, the drop line slides, and the block settles on drop", async ({
    page,
  }) => {
    await open(page);
    await setDoc(page, "<p>alpha</p><p>bravo</p><p>charlie</p><p>delta</p>");
    await page.getByText("alpha").hover();
    const grip = page.getByRole("button", { name: /^Block options/ });
    const g = (await grip.boundingBox())!;
    const c = (await page.getByText("charlie").boundingBox())!;
    const d = (await page.getByText("delta").boundingBox())!;
    await page.evaluate(() => (window.__anims = []));
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + 10, c.y + c.height + 4, { steps: 10 });
    await expect(page.locator(".cx-content .cx-drag-source")).toHaveCount(1);
    await expect(page.locator(".cx-handle[data-dragging]")).toHaveCount(1);
    const line = page.locator(".cx-drop-line[data-visible]");
    await expect(line).toHaveCount(1);
    const t1 = await line.evaluate((el) => (el as HTMLElement).style.transform);
    const transition = await line.evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(transition).toContain("transform");
    await page.mouse.move(d.x + 10, d.y + d.height + 4, { steps: 6 });
    await expect
      .poll(() => line.evaluate((el) => (el as HTMLElement).style.transform))
      .not.toBe(t1);
    await page.mouse.up();
    await expect
      .poll(() =>
        page.locator(".cx-content > *").evaluateAll((els) => els.map((e) => e.textContent)),
      )
      .toEqual(["bravo", "charlie", "delta", "alpha"]);
    await expect(page.locator(".cx-content .cx-drag-source")).toHaveCount(0);
    await expect(page.locator(".cx-drop-line[data-visible]")).toHaveCount(0);
    const anims = await page.evaluate(() => window.__anims!);
    expect(anims.some((a) => a.target === "p" && a.duration === 180)).toBe(true);
  });

  test("reduced motion: movement becomes a fade of at most 80 ms", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await setDoc(page, "<p>one</p><p></p>");
    await page.locator(".cx-content p").nth(1).click();
    await page.evaluate(() => (window.__anims = []));
    await page.keyboard.type("/divider");
    await page.keyboard.press("Enter");
    await expect(page.locator(".cx-content hr")).toHaveCount(1);
    const waapi = await page.evaluate(() => window.__anims!);
    expect(waapi.length).toBeGreaterThan(0);
    for (const a of waapi) {
      expect(a.props).toEqual(["opacity"]);
      expect(a.duration).toBeLessThanOrEqual(80);
    }
    await page.keyboard.press(`${MOD}+/`);
    await expect(page.getByRole("menu", { name: "Block" })).toBeVisible();
    const css = await runningProps(page);
    for (const a of css) {
      expect(a.duration, JSON.stringify(a)).toBeLessThanOrEqual(80);
      expect(
        a.props.filter((p) => p !== "opacity"),
        JSON.stringify(a),
      ).toEqual([]);
    }
  });
});
