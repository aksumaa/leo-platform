import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";

async function account(request: APIRequestContext, name: string, language = "en") {
  const email = `share-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email, password: "TestPass123!", full_name: name },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const headers = { Authorization: `Bearer ${body.access_token}` };
  const done = await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers,
    data: { preferred_language: language, libraries: [] },
  });
  expect(done.ok()).toBe(true);
  return { email, headers, access: body.access_token as string, refresh: body.refresh_token as string };
}

async function signIn(page: Page, user: { access: string; refresh: string }) {
  await page.addInitScript(({ access, refresh }) => {
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, user);
}

async function library(request: APIRequestContext, headers: Record<string, string>, name: string) {
  const created = await (await request.post(`${apiURL}/api/libraries`, { headers, data: { name } })).json();
  await request.post(`${apiURL}/api/thoughts`, {
    headers,
    data: { title: "Shared idea", content: "Notes for the group", library_id: created.id },
  });
  return created.id as string;
}

test("invite an editor, like and save, then remove access", async ({ page, browser, request }) => {
  const owner = await account(request, "Olivia Owner");
  const guest = await account(request, "Gus Guest");
  const name = `Group ${Date.now()}`;
  const id = await library(request, owner.headers, name);

  await signIn(page, owner);
  await page.goto(`/libraries/${id}`);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByLabel("Role").selectOption("editor");
  await page.getByRole("button", { name: "Create invite link" }).click();
  const link = await page.getByRole("textbox", { name: "Invite link" }).inputValue();
  expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole("link", { name: "Share on Telegram" })).toHaveAttribute("href", new RegExp(encodeURIComponent(link)));
  await expect(page.getByRole("radio", { name: /Selected people/ })).toBeChecked();

  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(link);
  await expect(guestPage).toHaveURL(/\/login/);
  await guestPage.getByLabel(/^Email/i).fill(guest.email);
  await guestPage.getByLabel(/^Password/i).fill("TestPass123!");
  await guestPage.getByRole("button", { name: /Sign In/i }).click();
  await expect(guestPage).toHaveURL(/\/invite\//);
  await guestPage.getByRole("button", { name: "Join library" }).click();
  await expect(guestPage.getByRole("heading", { name })).toBeVisible();

  await guestPage.getByLabel("Write your note").fill("Guest contribution");
  await guestPage.getByRole("button", { name: "Add a note" }).click();
  await expect(guestPage.getByRole("heading", { name: "Guest contribution" })).toBeVisible();

  const like = guestPage.locator("main header").getByRole("button", { name: /^Like/ });
  await like.click();
  await expect(guestPage.locator("main header").getByTestId("like-count")).toHaveText("1");
  await guestPage.locator("main header").getByRole("button", { name: "Save" }).click();
  await expect(guestPage.locator("main header").getByRole("button", { name: "Saved" })).toBeVisible();
  expect(await guestPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await guestPage.getByRole("heading", { name: "Shared idea" }).click();
  await expect(guestPage.getByText("Notes for the group")).toBeVisible();

  await guestPage.goto("/libraries");
  await expect(guestPage.getByRole("region", { name: "Saved" }).getByRole("heading", { name })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Guest contribution" })).toBeVisible();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("No members yet.")).toBeVisible();

  await guestPage.reload();
  await expect(guestPage.getByText("Save a shared library or note to find it here.")).toBeVisible();
  await guestPage.goto(`/libraries/${id}`);
  await expect(guestPage.getByRole("heading", { name: "This is not available" })).toBeVisible();
  await guestContext.close();
});

test("public library needs confirmation and appears on Explore", async ({ page, browser, request }) => {
  const owner = await account(request, "Pia Publisher");
  const reader = await account(request, "Rex Reader");
  const name = `Public ${Date.now()}`;
  const id = await library(request, owner.headers, name);

  await signIn(page, owner);
  await page.goto(`/libraries/${id}?share=1`);
  await page.getByRole("radio", { name: /Public/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Notes (1), including their tags")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("radio", { name: /Private/ })).toBeChecked();
  await page.getByRole("radio", { name: /Public/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Make public" }).click();
  await expect(page.getByRole("radio", { name: /Public/ })).toBeChecked();

  const readerContext = await browser.newContext();
  const readerPage = await readerContext.newPage();
  await signIn(readerPage, reader);
  await readerPage.route("**/api/explore**", (route) => route.fulfill({ status: 500, body: "{}" }), { times: 1 });
  await readerPage.goto("/explore");
  await readerPage.getByRole("button", { name: "Retry" }).click();
  await readerPage.getByRole("searchbox", { name: "Search public libraries" }).fill(name);
  await readerPage.getByRole("heading", { name }).click();
  await expect(readerPage.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(readerPage.getByRole("button", { name: "Add a note" })).toHaveCount(0);
  await readerPage.getByRole("button", { name: "Report" }).click();
  await readerPage.getByLabel("What is wrong?").fill("Testing the report flow");
  await readerPage.getByRole("button", { name: "Send report" }).click();
  await expect(readerPage.getByText("Thank you. Your report was received.")).toBeVisible();

  await readerPage.goto("/explore");
  await readerPage.getByRole("searchbox", { name: "Search public libraries" }).fill(`missing-${Date.now()}`);
  await expect(readerPage.getByText("Nothing matches that search")).toBeVisible();
  await readerContext.close();
});

for (const [language, heading] of [
  ["ru", "Обзор"],
  ["uz", "Kashf etish"],
] as const) {
  test(`Explore is localized in ${language}`, async ({ page, request }) => {
    await signIn(page, await account(request, "Locale User", language));
    await page.goto("/explore");
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  });
}
