import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const stubURL = process.env.SPEECH_STUB_URL ?? "http://127.0.0.1:8765";

async function signIn(page: Page, request: APIRequestContext, language = "en") {
  const email = `tg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email, password: "TestPass123!", full_name: "Telegram User" },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const headers = { Authorization: `Bearer ${body.access_token}` };
  const onboarded = await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers,
    data: { preferred_language: language, libraries: ["Work"] },
  });
  expect(onboarded.ok()).toBe(true);
  await page.addInitScript(({ access, refresh }) => {
    if (window.sessionStorage.getItem("e2e.signed")) return;
    window.sessionStorage.setItem("e2e.signed", "1");
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, { access: body.access_token, refresh: body.refresh_token });
  return headers;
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

test("connect and disconnect Telegram from Settings", async ({ page, request, context }) => {
  const headers = await signIn(page, request);
  await context.route("https://t.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "Telegram" }));
  await page.goto("/settings");
  const panel = page.getByTestId("telegram-connection");

  const popupPromise = context.waitForEvent("page");
  await panel.getByRole("button", { name: "Connect Telegram" }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/^https:\/\/t\.me\/leo_e2e_bot\?start=[A-Za-z0-9_-]+$/);
  const url = popup.url();
  await popup.close();
  await expect(panel.getByRole("link", { name: "Open Telegram" })).toHaveAttribute("href", url);
  await expect(panel.getByText("expires in 10 minutes")).toBeVisible();

  const chat = Date.now();
  const code = new URL(url).searchParams.get("start");
  await sendUpdate(request, chat, `/start ${code}`);
  await expect(panel.getByText("Telegram is connected.")).toBeVisible();

  await sendUpdate(request, chat, "Note from Telegram");
  const notes = await (await request.get(`${apiURL}/api/thoughts`, { headers })).json();
  expect(notes.items.map((item: { content: string }) => item.content)).toContain("Note from Telegram");
  const messages = (await (await request.get(`${stubURL}/telegram/messages`)).json()) as Array<{ chat_id: number; text: string }>;
  expect(messages.filter((message) => message.chat_id === chat).at(-1)?.text).toBe("Note saved ✅\nChoose a shelf, or leave it in Inbox.");

  await page.reload();
  await expect(panel.getByText("Telegram is connected.")).toBeVisible();
  await panel.getByRole("button", { name: "Disconnect Telegram" }).click();
  await expect(panel.getByRole("button", { name: "Connect Telegram" })).toBeEnabled();
});

test("Settings handles Telegram being unavailable or failing", async ({ page, request, context }) => {
  await signIn(page, request, "uz");
  await page.route("**/api/telegram/link", (route) =>
    route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "Telegram could not be reached" }) }),
  );
  await page.goto("/settings");
  const panel = page.getByTestId("telegram-connection");
  await panel.getByRole("button", { name: "Telegramni ulash" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Telegram bilan bog‘lanib bo‘lmadi. Keyinroq urinib ko‘ring.");
  await expect.poll(() => context.pages().length).toBe(1);

  await page.route("**/api/telegram/status", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false, connected: false }) }),
  );
  await page.reload();
  await expect(panel.getByText("Bu serverda Telegram mavjud emas.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Telegramni ulash" })).toBeDisabled();
});

test("daily limits show a clear message", async ({ page, request }) => {
  await signIn(page, request);
  const limited = {
    status: 429,
    contentType: "application/json",
    body: JSON.stringify({ detail: "limit", code: "daily_limit" }),
  };
  await page.route("**/api/assistant/ask", (route) => route.fulfill(limited));
  await page.goto("/assistant");
  await page.getByPlaceholder(/Ask about your notes/).fill("hello");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("You have reached your daily AI assistant limit. It resets at 00:00 UTC.")).toBeVisible();

  await page.route("**/api/transcriptions", (route) => route.fulfill(limited));
  await page.goto("/thoughts/new");
  await page.getByRole("button", { name: "Voice to text" }).click();
  const audio = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(64)]);
  await page.getByTestId("voice-file-input").setInputFiles({ name: "clip.ogg", mimeType: "audio/ogg", buffer: audio });
  await page.getByRole("button", { name: "Transcribe", exact: true }).click();
  await expect(page.getByTestId("voice-to-text").getByRole("alert")).toContainText("daily transcription limit");
});

test("Mini App uses openTelegramLink and logs in via verified initData", async ({ page, request }) => {
  const headers = await signIn(page, request);
  let scriptRequested = false;
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    scriptRequested = true;
    return route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `
        window.__openedTgLinks = window.__openedTgLinks || [];
        window.Telegram = {
          WebApp: {
            initData: "query_id=test&user=%7B%22id%22%3A123%7D&auth_date=1700000000&hash=abc",
            ready: function () {},
            expand: function () {},
            openTelegramLink: function (url) { window.__openedTgLinks.push(url); },
          },
        };
      `,
    });
  });
  // With a backend that lacks one-tap linking, Settings Connect uses openTelegramLink without window.open.
  await page.route("**/api/telegram/webapp/link", (route) =>
    route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "Not Found" }) }),
  );
  await page.route("**/api/auth/telegram", (route) =>
    route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "Not linked" }) }),
  );
  await page.goto("/settings");
  expect(scriptRequested).toBe(true);
  const panel = page.getByTestId("telegram-connection");
  await panel.getByRole("button", { name: "Connect Telegram" }).click();
  await expect(panel.getByRole("link", { name: "Open Telegram" })).toBeVisible();
  const opened = await page.evaluate(() => (window as unknown as { __openedTgLinks: string[] }).__openedTgLinks);
  expect(opened.length).toBe(1);
  expect(opened[0]).toMatch(/^https:\/\/t\.me\/leo_e2e_bot\?start=[A-Za-z0-9_-]+$/);

  // When Mini App initData is linked and local tokens are absent, AppProvider signs in via /api/auth/telegram.
  const me = await (await request.get(`${apiURL}/api/auth/me`, { headers })).json();
  const tokens = await page.evaluate(() => ({
    access: window.localStorage.getItem("leo.access"),
    refresh: window.localStorage.getItem("leo.refresh"),
  }));
  await page.evaluate(() => {
    window.localStorage.removeItem("leo.access");
    window.localStorage.removeItem("leo.refresh");
  });
  await page.route("**/api/auth/telegram", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: tokens.access,
        refresh_token: tokens.refresh,
        token_type: "bearer",
        user: me,
      }),
    }),
  );
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
});
