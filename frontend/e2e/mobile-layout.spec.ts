import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

async function account(request: APIRequestContext, page: Page, language = "en") {
  const email = `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email, password: "TestPass123!", full_name: "Mobile Tester" },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const headers = { Authorization: `Bearer ${body.access_token}` };
  await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers,
    data: { preferred_language: language, libraries: ["Work"] },
  });
  await page.addInitScript(
    ({ access, refresh, locale }) => {
      window.localStorage.setItem("leo.access", access);
      window.localStorage.setItem("leo.refresh", refresh);
      window.localStorage.setItem("leo.remember", "1");
      if (!window.sessionStorage.getItem("mobile-prefs")) {
        window.localStorage.setItem("leo.preferences", JSON.stringify({ theme: "light", locale }));
        window.sessionStorage.setItem("mobile-prefs", "1");
      }
    },
    { access: body.access_token, refresh: body.refresh_token, locale: language },
  );
  return headers;
}

async function expectFits(page: Page, label: string) {
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - width;
    const smallInputs = [...document.querySelectorAll<HTMLElement>("input:not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea")]
      .filter((node) => node.checkVisibility({ visibilityProperty: true }))
      .filter((node) => parseFloat(getComputedStyle(node).fontSize) < 16)
      .map((node) => node.outerHTML.slice(0, 80));
    return { overflow, smallInputs };
  });
  expect(result.overflow, `${label} horizontal overflow`).toBeLessThanOrEqual(0);
  expect(result.smallInputs, `${label} input font size`).toEqual([]);
}

for (const language of ["en", "ru", "uz"]) {
  test(`pages fit 360px in ${language}`, async ({ page, request }) => {
    await page.addInitScript((locale) => {
      if (!window.localStorage.getItem("leo.preferences")) {
        window.localStorage.setItem("leo.preferences", JSON.stringify({ theme: "light", locale }));
      }
    }, language);
    for (const path of ["/", "/login", "/signup"]) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectFits(page, path);
    }

    const headers = await account(request, page, language);
    const libraries = await (await request.get(`${apiURL}/api/libraries`, { headers })).json();
    const note = await (
      await request.post(`${apiURL}/api/thoughts`, {
        headers,
        data: { title: "Supercalifragilisticexpialidocious".repeat(2), content: "Mobile note", library_id: libraries[0].id },
      })
    ).json();
    const book = await (await request.post(`${apiURL}/api/books`, { headers, data: { title: "Mobile book" } })).json();
    await request.post(`${apiURL}/api/books/${book.id}/chapters`, { headers, data: { title: "One", content: "Text" } });
    await request.post(`${apiURL}/api/vocabulary`, { headers, data: { word: "coherent", translation: "clear" } });

    const paths = [
      "/dashboard",
      "/thoughts",
      `/thoughts/${note.id}`,
      "/thoughts/new?type=voice",
      "/thoughts/new?type=document",
      "/libraries",
      `/libraries/${libraries[0].id}`,
      "/assistant",
      "/books",
      `/books/${book.id}`,
      "/learning",
      "/search",
      "/settings",
      "/explore",
      "/coins",
    ];
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("main h1, main h2").first()).toBeVisible();
      await expectFits(page, path);
    }
  });
}

test("mobile menus open, hold preferences, and close on navigation", async ({ page, request }) => {
  await page.goto("/");
  const header = page.locator("header").first();
  await expect(header.getByRole("button")).toHaveCount(1);
  await header.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.locator("[data-mobile-drawer]");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: /Log in|Sign in/i })).toBeVisible();
  await drawer.getByRole("link", { name: "FAQ" }).click();
  await expect(drawer).toHaveCount(0);

  await page.goto("/login");
  await page.getByRole("button", { name: "Open menu" }).click();
  await drawer.getByLabel("Language").selectOption("ru");
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await drawer.getByRole("link").last().click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(drawer).toHaveCount(0);

  await account(request, page);
  await page.goto("/dashboard");
  const appHeader = page.locator("header.mobile-header");
  await expect(appHeader.getByRole("link", { name: "LEO" })).toBeVisible();
  await expect(appHeader.getByRole("button")).toHaveCount(1);
  const menu = page.locator("#app-menu");
  await expect(menu).toBeHidden();
  await appHeader.getByRole("button", { name: "Open menu" }).click();
  await expect(menu).toBeVisible();
  await expect(menu.getByLabel("Language")).toBeVisible();
  await menu.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect(menu).toBeHidden();
});

test("creates a note on a phone with Save in view", async ({ page, request }) => {
  const headers = await account(request, page);
  await page.goto("/thoughts");
  await page.locator("main").getByRole("link", { name: "New thought" }).first().click();
  await expect(page).toHaveURL(/\/thoughts\/new/);
  await page.getByLabel("Title").fill("Phone note");
  await page.getByLabel("Content").fill("Written on a small screen");
  const save = page.locator("main").getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeInViewport();
  const box = await save.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await save.click();
  await expect(page).toHaveURL(/\/thoughts\/(?!new)[^/]+$/);
  const notes = await (await request.get(`${apiURL}/api/thoughts`, { headers })).json();
  const list = Array.isArray(notes) ? notes : notes.items;
  expect(list.some((note: { title: string }) => note.title === "Phone note")).toBe(true);
});

test("quick capture opens as a full-height sheet", async ({ page, request }) => {
  await account(request, page);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#app-menu").getByRole("button", { name: "Quick Capture" }).click();
  const sheet = page.getByRole("dialog", { name: "Quick Capture" });
  const box = await sheet.boundingBox();
  expect(box?.width).toBe(360);
  expect(box?.height).toBe(740);
});

test("Telegram Mini App is readied and uses the back button", async ({ page, request }) => {
  await account(request, page);
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => route.fulfill({ contentType: "application/javascript", body: "" }));
  await page.addInitScript(() => {
    const calls: string[] = [];
    let back: (() => void) | null = null;
    const w = window as unknown as Record<string, unknown>;
    w.__tgCalls = calls;
    w.__tgBack = () => back?.();
    w.Telegram = {
      WebApp: {
        platform: "ios",
        initData: "query_id=1",
        viewportStableHeight: 700,
        safeAreaInset: { top: 20, bottom: 10, left: 0, right: 0 },
        contentSafeAreaInset: { top: 30, bottom: 0, left: 0, right: 0 },
        ready: () => calls.push("ready"),
        expand: () => calls.push("expand"),
        isVersionAtLeast: () => true,
        onEvent: () => {},
        offEvent: () => {},
        BackButton: {
          show: () => calls.push("show"),
          hide: () => calls.push("hide"),
          onClick: (handler: () => void) => (back = handler),
          offClick: () => (back = null),
        },
      },
    };
  });
  await page.goto("/dashboard");
  await expect(page.locator("html")).toHaveAttribute("data-telegram", "true");
  const calls = () => page.evaluate(() => (window as unknown as { __tgCalls: string[] }).__tgCalls);
  expect(await calls()).toEqual(expect.arrayContaining(["ready", "expand"]));
  const padding = await page.locator("header.mobile-header").evaluate((node) => getComputedStyle(node).paddingTop);
  expect(padding).toBe("58px");

  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#app-menu").getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect.poll(calls).toContain("show");
  await page.evaluate(() => (window as unknown as { __tgBack: () => void }).__tgBack());
  await expect(page).toHaveURL(/\/dashboard/);
});

test("a new note does not default to a shared library", async ({ page, request }) => {
  const headers = await account(request, page);
  const libraries = (await (await request.get(`${apiURL}/api/libraries`, { headers })).json()) as Array<{ id: string; kind: string }>;
  const work = libraries.find((item) => item.kind !== "inbox")!;
  const inbox = libraries.find((item) => item.kind === "inbox")!;
  const shared = await request.put(`${apiURL}/api/libraries/${work.id}`, { headers, data: { visibility: "selected" } });
  expect(shared.ok()).toBe(true);
  await request.get(`${apiURL}/api/libraries/${work.id}`, { headers });

  await page.goto("/thoughts/new");
  const select = page.locator("main select").first();
  await expect(select).toHaveValue(inbox.id);
  await select.selectOption(work.id);
  await expect(select).toHaveValue(work.id);

  await page.goto(`/thoughts/new?library=${work.id}`);
  await expect(select).toHaveValue(work.id);
});

test("Uzbek dates and relative time are readable", async ({ page, request }) => {
  const headers = await account(request, page, "uz");
  const libraries = await (await request.get(`${apiURL}/api/libraries`, { headers })).json();
  await request.post(`${apiURL}/api/thoughts`, { headers, data: { title: "Sana", content: "Matn", library_id: libraries[0].id } });
  await page.clock.setFixedTime(new Date(Date.now() + 5 * 60_000));
  await page.goto("/thoughts");
  await expect(page.locator("main")).toContainText(/[56] daqiqa oldin/);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator("header")).toContainText(/\d+-[a-z]+, (yakshanba|dushanba|seshanba|chorshanba|payshanba|juma|shanba)/);
  await expect(page.locator("main")).not.toContainText(/M\d{2}|yesterday/);
});

test("bottom tabs and shelves work on a phone", async ({ page, request }) => {
  const headers = await account(request, page);
  const libraries = (await (await request.get(`${apiURL}/api/libraries`, { headers })).json()) as Array<{ id: string; name: string }>;
  const work = libraries.find((item) => item.name === "Work")!;
  await page.goto("/dashboard");
  const tabs = page.getByTestId("mobile-tabs");
  await expect(tabs.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Shelves" }).getByRole("link", { name: /Work/ })).toBeVisible();

  await tabs.getByRole("button", { name: "Quick Capture" }).click();
  const sheet = page.getByRole("dialog", { name: "Quick Capture" });
  await expect(sheet.getByRole("button", { name: "Inbox" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Work" }).click();
  await sheet.locator("textarea").fill("Shelved from phone");
  await sheet.getByRole("button", { name: "Save thought" }).click();
  await expect(sheet).toHaveCount(0);
  const notes = await (await request.get(`${apiURL}/api/thoughts`, { headers })).json();
  expect(notes.items[0].library_id).toBe(work.id);

  await tabs.getByRole("link", { name: "Thoughts" }).click();
  await expect(page).toHaveURL(/\/thoughts$/);
  const main = page.locator("main");
  await main.getByRole("button", { name: "Inbox" }).click();
  await expect(main.getByText("Shelved from phone").filter({ visible: true })).toHaveCount(0);
  await main.getByRole("button", { name: "Work" }).click();
  await expect(main.getByText("Shelved from phone").filter({ visible: true }).first()).toBeVisible();

  await tabs.getByRole("link", { name: "Shelves" }).click();
  // The note card on /thoughts also matches /Work/ and stays hidden in the DOM after navigation.
  await expect(page).toHaveURL(/\/libraries$/);
  await expect(main.getByRole("heading", { level: 1, name: "My Libraries" })).toBeVisible();
  await main.getByRole("link", { name: /Work/ }).and(main.locator(`a[href="/libraries/${work.id}"]`)).click();
  await expect(page).toHaveURL(new RegExp(`/libraries/${work.id}$`));
  await expectFits(page, "library");

  await page.goto("/thoughts/new");
  await expect(main.getByLabel("Title")).toBeVisible();
  await expect(tabs).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await expect(main).toBeVisible();
  await expect(tabs).toBeHidden();
});
