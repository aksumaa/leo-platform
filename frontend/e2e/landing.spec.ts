import { expect, test, type Page } from "@playwright/test";

const viewports = [
  { name: "mobile", width: 360, height: 740 },
  { name: "desktop", width: 1440, height: 900 },
];

async function scrollTo(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function puzzleAt(page: Page, progress: number) {
  const y = await page.locator("#second-brain").evaluate((node, p) => {
    const rect = node.getBoundingClientRect();
    return window.scrollY + rect.top + (rect.height - window.innerHeight) * p;
  }, progress);
  await scrollTo(page, y);
}

async function pieceOpacity(page: Page) {
  return page.locator("#second-brain path[data-piece]").evaluateAll((nodes) => nodes.map((node) => Number(getComputedStyle(node).opacity)));
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const viewport of viewports) {
  test.describe(`landing ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("header, copy, and layout fit in every language and theme", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("/");
      const header = page.locator("header").first();
      const mark = header.locator('img[src*="logo-mark"]');
      await expect(mark).toBeVisible();
      await expect.poll(() => mark.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      await expect(page.locator('img[src*="/_next/image"]')).toHaveCount(0);
      await expect(header.getByText("Learn. Organize. Grow.")).toBeVisible();
      await expect(page.locator('a[href="/colors"]')).toHaveCount(0);
      await expect(page.getByText("In development")).toHaveCount(0);

      const controls = viewport.width < 1024 ? page.locator("[data-mobile-drawer]") : header;
      if (viewport.width < 1024) await header.getByRole("button", { name: "Open menu" }).click();

      for (const [code, lang] of [["RU", "ru"], ["UZ", "uz"], ["EN", "en"]] as const) {
        await controls.locator('button[aria-haspopup="menu"]').click();
        await page.getByRole("menuitemradio", { name: new RegExp(`^${code}`) }).click();
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expectNoHorizontalScroll(page);
        const box = await header.boundingBox();
        expect(box?.width).toBeLessThanOrEqual(viewport.width);
      }

      await controls.getByRole("button", { name: "Dark" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await expectNoHorizontalScroll(page);
      expect(errors).toEqual([]);
    });

    test("language switcher works with the keyboard", async ({ page }) => {
      await page.goto("/");
      if (viewport.width < 1024) await page.getByRole("button", { name: "Open menu" }).click();
      const trigger = page.locator(viewport.width < 1024 ? '[data-mobile-drawer] button[aria-haspopup="menu"]' : 'header button[aria-haspopup="menu"]');
      await expect(trigger.locator("svg").first()).toBeVisible();
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("menu")).toBeVisible();
      await page.keyboard.press("Home");
      await expect(page.getByRole("menuitemradio", { name: /^UZ/ })).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("menuitemradio", { name: /^RU/ })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator("html")).toHaveAttribute("lang", "ru");
      await expect(trigger).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

    test("puzzle book assembles on scroll and reverses", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("#second-brain")).toHaveAttribute("data-mode", viewport.width >= 1024 ? "full" : "light");
      await expect(page.locator("#second-brain path[data-piece]")).toHaveCount(8);
      await expect(page.locator("#second-brain img")).toHaveCount(0);

      await puzzleAt(page, 0);
      await expect.poll(async () => Math.max(...(await pieceOpacity(page)))).toBe(0);
      await puzzleAt(page, 0.98);
      await expect.poll(async () => Math.min(...(await pieceOpacity(page)))).toBe(1);
      const leaf = page.locator("[data-leaf] > g");
      await expect.poll(() => leaf.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(1);
      await puzzleAt(page, 0);
      await expect.poll(async () => Math.max(...(await pieceOpacity(page)))).toBe(0);
      await expectNoHorizontalScroll(page);
    });

    test("example windows enlarge and close with Escape", async ({ page }) => {
      await page.goto("/");
      const keep = page.locator("#keep");
      await keep.scrollIntoViewIfNeeded();
      await expect(keep.getByRole("heading", { name: "What you can keep in LEO" })).toBeVisible();
      await expect(keep.locator("[data-keep]")).toHaveCount(4);
      await expect(keep.locator("img")).toHaveCount(0);
      await expect(keep.getByText("Example data")).toBeVisible();

      const list = keep.locator("[data-keep-list]");
      const swipeable = await list.evaluate((node) => getComputedStyle(node).overflowX === "auto" && node.scrollWidth > node.clientWidth);
      expect(swipeable).toBe(viewport.width < 1024);
      const tops = await keep.locator("[data-keep]").evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).offsetTop));
      expect(new Set(tops).size).toBe(viewport.width < 1024 ? 1 : 2);

      const opener = keep.getByRole("button", { name: "Enlarge: Startup ideas" });
      await opener.click();
      const dialog = page.getByRole("dialog", { name: "Startup ideas" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Building")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
      await expectNoHorizontalScroll(page);
    });

    test("assistant demo types and book page flips", async ({ page }) => {
      await page.goto("/");
      const assistant = page.locator("#assistant");
      await assistant.scrollIntoViewIfNeeded();
      await expect(assistant.locator("[data-demo]")).toHaveText("Demo");
      await expect(assistant.locator("[data-typed]").nth(1)).toContainText("daily reading");

      const flip = page.locator("[data-flip]");
      await flip.scrollIntoViewIfNeeded();
      const button = page.getByRole("button", { name: "Turn page" });
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "false");
    });

    test("reduced motion shows the finished book", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await expect(page.locator("#second-brain")).toHaveAttribute("data-mode", "still");
      await expect.poll(async () => Math.min(...(await pieceOpacity(page)))).toBe(1);
      await expect(page.locator("#second-brain [data-card]")).toHaveCount(0);
      const opacity = await page.locator("[data-keep]").first().evaluate((node) => getComputedStyle(node).opacity);
      expect(opacity).toBe("1");
    });
  });
}

test("help section and coming soon pricing in every language", async ({ page }) => {
  const copy = { en: ["How LEO helps", "Coming soon"], ru: ["Чем помогает LEO", "Скоро"], uz: ["LEO qanday yordam beradi", "Tez orada"] };
  await page.goto("/");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="icon"][href*="icon.png"]')).toHaveCount(1);
  for (const [locale, [help, soon]] of Object.entries(copy)) {
    await page.evaluate((value) => window.localStorage.setItem("leo.preferences", JSON.stringify({ theme: "light", locale: value })), locale);
    await page.reload();
    await expect(page.locator("#help h2")).toHaveText(help);
    await expect(page.locator("#help li")).toHaveCount(4);
    for (const plan of ["free", "pro"]) await expect(page.locator(`[data-plan="${plan}"]`)).toContainText(soon);
  }
  await page.locator('#pricing a[href="/signup"]').click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.locator('img[src*="logo-mark"]').first()).toBeVisible();
});
