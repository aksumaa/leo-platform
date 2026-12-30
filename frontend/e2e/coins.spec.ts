import { createHmac } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const stubURL = process.env.SPEECH_STUB_URL ?? "http://127.0.0.1:8765";

const uniqueEmail = () => `coins-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

async function account(request: APIRequestContext, language = "en") {
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email: uniqueEmail(), password: "TestPass123!", full_name: "Coin User" },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const headers = { Authorization: `Bearer ${body.access_token}` };
  const onboarded = await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers,
    data: { preferred_language: language, libraries: ["Work"] },
  });
  expect(onboarded.ok()).toBe(true);
  return { headers, access: body.access_token as string, refresh: body.refresh_token as string };
}

async function signIn(page: Page, request: APIRequestContext, language = "en") {
  const user = await account(request, language);
  await page.addInitScript(({ access, refresh }) => {
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, user);
  return user.headers;
}

async function sendUpdate(request: APIRequestContext, chat: number, text: string) {
  const response = await request.post(`${apiURL}/api/telegram/webhook`, {
    headers: { "X-Telegram-Bot-Api-Secret-Token": "e2e-secret" },
    data: {
      update_id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
      message: {
        message_id: 1,
        from: { id: chat, is_bot: false, first_name: "Aziz", language_code: "en" },
        chat: { id: chat, type: "private" },
        text,
      },
    },
  });
  expect(response.status()).toBe(200);
}

function initData(id: number) {
  const fields: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: "Aziz" }),
  };
  const check = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update("1:e2e").digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

test("coins page shows balance, limits and an invite link that works", async ({ page, request, context, browser }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const headers = await signIn(page, request);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Coins & Pro" }).click();
  await expect(page.getByTestId("coin-balance")).toHaveText("5 coins");
  await expect(page.getByTestId("coin-plan")).toContainText("Pro until");
  await expect(page.getByRole("button", { name: "Get Pro" })).toBeDisabled();
  await expect(page.getByText("You need 45 more coins.")).toBeVisible();
  await expect(page.getByTestId("meter-assistant")).toContainText("20 of 20 left");
  await expect(page.getByTestId("meter-transcription")).toContainText("30 of 30 left");
  await expect(page.getByTestId("meter-storage")).toContainText("0 MB of 2 GB used");
  await expect(page.getByText("AI requests per day: 3")).toBeVisible();
  await expect(page.getByRole("list", { name: "History" })).toContainText("Welcome bonus");
  await expect(page.getByRole("textbox", { name: "Telegram link" })).toHaveValue(/^https:\/\/t\.me\/leo_e2e_bot\?start=ref_/);

  const link = await page.getByRole("textbox", { name: "Website link" }).inputValue();
  await page.getByRole("group", { name: "Website link" }).getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  const friend = await browser.newPage();
  await friend.goto(`/${new URL(link).search}`);
  await friend.locator('a[href="/signup"]:visible').first().click();
  await friend.getByLabel(/Full name/i).fill("Invited Friend");
  await friend.getByLabel(/^Email/i).fill(uniqueEmail());
  await friend.getByLabel(/^Password/i).fill("TestPass123!");
  await friend.getByLabel(/Confirm password/i).fill("TestPass123!");
  await friend.getByRole("checkbox").check();
  await friend.getByRole("button", { name: /Create account/i }).click();
  await expect(friend).toHaveURL(/\/onboarding/);
  await friend.close();

  await page.reload();
  await expect(page.getByText("In progress: 1 · Rewarded: 0")).toBeVisible();

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.setViewportSize({ width: 1280, height: 800 });

  // Remaining usage next to the features.
  await page.goto("/thoughts/new");
  await page.getByRole("button", { name: "Voice to text" }).click();
  await expect(page.getByTestId("usage-transcription")).toContainText("30 of 30 left");
  const audio = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(64)]);
  await page.getByTestId("voice-file-input").setInputFiles({ name: "clip.ogg", mimeType: "audio/ogg", buffer: audio });
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await expect(page.getByTestId("usage-transcription")).toContainText("29 of 30 left");

  const libraries = await (await request.get(`${apiURL}/api/libraries`, { headers })).json();
  await page.goto(`/libraries/${libraries[0].id}`);
  await expect(page.getByTestId("usage-storage")).toContainText("2 GB of 2 GB left");
  await page.route("**/api/documents", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 413, json: { detail: "full", code: "storage_limit" } })
      : route.fallback(),
  );
  await page.locator('input[type="file"]').setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
  await expect(page.getByText(/Your storage is full/)).toBeVisible();
});

test("coins page handles load and redemption errors", async ({ page, request }) => {
  const headers = await signIn(page, request);
  await page.route("**/api/coins", (route) => route.fulfill({ status: 500, json: { detail: "down" } }));
  await page.goto("/coins");
  await expect(page.getByText("Your coins could not be loaded. Try again.")).toBeVisible();
  const real = await (await request.get(`${apiURL}/api/coins`, { headers })).json();
  await page.unroute("**/api/coins");
  await page.route("**/api/coins", (route) =>
    route.fulfill({
      json: {
        ...real,
        balance: 120,
        plan: "free",
        pro_until: null,
        history: [],
        usage: { ...real.usage, storage: { used: 200 * 1024 ** 2, limit: 100 * 1024 ** 2, remaining: 0 } },
      },
    }),
  );
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("coin-plan")).toHaveText("Free");
  await expect(page.getByText(/over the free storage limit/)).toBeVisible();
  await expect(page.getByText("No coin activity yet.")).toBeVisible();

  const ids: string[] = [];
  await page.route("**/api/coins/redeem", async (route) => {
    ids.push(route.request().postDataJSON().request_id);
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (ids.length === 1) await route.abort();
    else await route.fulfill({ status: 409, json: { detail: "stale", code: "stale" } });
  });
  await page.getByRole("button", { name: "Get Pro" }).dblclick();
  await expect(page.getByText("That did not work. Try again.")).toBeVisible();
  expect(ids).toHaveLength(1);
  await page.getByRole("button", { name: "Get Pro" }).click();
  await expect(page.getByText("Your balance changed. Check it and try again.")).toBeVisible();
  expect(ids[1]).toBe(ids[0]);
});

for (const [language, balance, button, left] of [
  ["ru", "Монет: 5", "Получить Pro", "Осталось 20 из 20"],
  ["uz", "5 coin", "Pro olish", "20 dan 20 qoldi"],
]) {
  test(`coins page in ${language}`, async ({ page, request }) => {
    await signIn(page, request, language);
    await page.goto("/coins");
    await expect(page.getByTestId("coin-balance")).toHaveText(balance);
    await expect(page.getByRole("button", { name: button })).toBeVisible();
    await expect(page.getByTestId("meter-assistant")).toContainText(left);
  });
}

test("bot commands and the Mini App coins page", async ({ page, request }) => {
  const { headers } = await account(request);
  const { url } = await (await request.post(`${apiURL}/api/telegram/link`, { headers })).json();
  const chat = Date.now();
  await sendUpdate(request, chat, `/start ${new URL(url).searchParams.get("start")}`);
  await sendUpdate(request, chat, "/coins");
  await sendUpdate(request, chat, "/invite");
  const messages: { chat_id: number; text: string }[] = await (await request.get(`${stubURL}/telegram/messages`)).json();
  const texts = messages.filter((m) => m.chat_id === chat).map((m) => m.text).join("\n");
  expect(texts).toContain("Balance: 5 coins");
  expect(texts).toContain("?start=ref_");

  await page.route("https://telegram.org/js/telegram-web-app.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.__opened = []; window.Telegram = { WebApp: { initData: ${JSON.stringify(initData(chat))},
        ready() {}, expand() {}, openTelegramLink(url) { window.__opened.push(url); } } };`,
    }),
  );
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/coins");
  await expect(page.getByTestId("coin-balance")).toHaveText("5 coins");
  await page.getByRole("group", { name: "Telegram link" }).getByRole("button", { name: "Share in Telegram" }).click();
  const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  expect(opened[0]).toContain("https://t.me/share/url?url=");
});
