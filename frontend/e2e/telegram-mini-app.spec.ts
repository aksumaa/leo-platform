import { createHmac } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const stubURL = process.env.SPEECH_STUB_URL ?? "http://127.0.0.1:8765";
const PASSWORD = "TestPass123!";

interface BotButton {
  text: string;
  callback_data?: string;
  url?: string;
}
interface BotMessage {
  chat_id: number;
  text: string;
  reply_markup?: { inline_keyboard: BotButton[][] };
}

function uniqueId() {
  return Date.now() * 1000 + Math.floor(Math.random() * 1000);
}

function uniqueEmail() {
  return `mini-${uniqueId()}@example.com`;
}

function initData(id: number, language = "en", ageSeconds = 0) {
  const fields: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000) - ageSeconds),
    query_id: "e2e",
    user: JSON.stringify({ id, first_name: "Aziz", language_code: language }),
  };
  const check = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update("1:e2e").digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

async function openAsMiniApp(page: Page, data: string) {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `window.__tgEvents = {};
        window.Telegram = { WebApp: {
          initData: ${JSON.stringify(data)},
          ready() {}, expand() {}, openTelegramLink() {},
          onEvent(name, handler) { window.__tgEvents[name] = handler; },
          offEvent(name) { delete window.__tgEvents[name]; },
        } };`,
    }),
  );
}

async function onboard(request: APIRequestContext, token: string, language = "en") {
  const headers = { Authorization: `Bearer ${token}` };
  const response = await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers,
    data: { preferred_language: language, libraries: ["Work"] },
  });
  expect(response.ok()).toBe(true);
  return headers;
}

async function emailAccount(request: APIRequestContext) {
  const email = uniqueEmail();
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email, password: PASSWORD, full_name: "Web User" },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  return { email, body, headers: await onboard(request, body.access_token) };
}

async function telegramAccount(request: APIRequestContext, data: string, language = "en") {
  const response = await request.post(`${apiURL}/api/telegram/webapp/register`, { data: { init_data: data } });
  expect(response.ok()).toBe(true);
  return onboard(request, (await response.json()).access_token, language);
}

async function webhook(request: APIRequestContext, update: object) {
  const response = await request.post(`${apiURL}/api/telegram/webhook`, {
    headers: { "X-Telegram-Bot-Api-Secret-Token": "e2e-secret" },
    data: { update_id: uniqueId(), ...update },
  });
  expect(response.status()).toBe(200);
}

function botMessage(chat: number, text: string) {
  return { message_id: 7, from: { id: chat, is_bot: false, first_name: "Aziz" }, chat: { id: chat, type: "private" }, text };
}

async function lastReply(request: APIRequestContext, chat: number): Promise<BotMessage> {
  const messages = (await (await request.get(`${stubURL}/telegram/messages`)).json()) as BotMessage[];
  const reply = messages.filter((message) => message.chat_id === chat).at(-1);
  if (!reply) throw new Error("No bot reply");
  return reply;
}

function button(reply: BotMessage, text: string): BotButton {
  const found = reply.reply_markup?.inline_keyboard.flat().find((item) => item.text === text);
  if (!found) throw new Error(`No "${text}" button`);
  return found;
}

async function press(request: APIRequestContext, chat: number, reply: BotMessage, text: string) {
  const message = botMessage(chat, reply.text);
  await webhook(request, { callback_query: { id: "1", from: message.from, message, data: button(reply, text).callback_data } });
  return lastReply(request, chat);
}

async function fillLogin(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Sign In" }).click();
}

test("a new Telegram user signs up in the Mini App in their language", async ({ page, request }) => {
  const data = initData(uniqueId(), "uz");
  await openAsMiniApp(page, data);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  const panel = page.getByTestId("mini-app-sign-in");
  await expect(panel.getByRole("heading", { name: "LEO’ga xush kelibsiz" })).toBeVisible();
  await panel.getByRole("button", { name: "Telegram orqali davom etish" }).click();
  await expect(panel.getByRole("alert")).toBeVisible();

  await page.getByRole("combobox").selectOption("ru");
  await expect(panel.getByRole("heading", { name: "Добро пожаловать в LEO" })).toBeVisible();
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Продолжить с Telegram" }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  const signedIn = await (await request.post(`${apiURL}/api/auth/telegram`, { data: { init_data: data } })).json();
  expect(signedIn.user.email).toBeNull();
  expect(signedIn.user.preferred_language).toBe("ru");
});

test("an existing account signs in, links Telegram, and resumes after logout", async ({ page, request }) => {
  const account = await emailAccount(request);
  await openAsMiniApp(page, initData(uniqueId()));
  await page.goto("/settings");
  await page.getByRole("button", { name: "I already have a LEO account" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "I already have a LEO account" }).click();
  await expect(page.getByLabel("Connect this Telegram account after signing in")).toBeChecked();
  await fillLogin(page, account.email);
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText("Telegram is connected.")).toBeVisible();

  await page.locator("aside").getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("button", { name: "Continue with Telegram" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("Settings links Telegram in one tap and explains conflicts", async ({ page, request }) => {
  const taken = initData(uniqueId());
  await telegramAccount(request, taken);
  const account = await emailAccount(request);
  await page.addInitScript(({ access, refresh }) => {
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, { access: account.body.access_token, refresh: account.body.refresh_token });

  await openAsMiniApp(page, taken);
  await page.goto("/settings");
  const panel = page.getByTestId("telegram-connection");
  await panel.getByRole("button", { name: "Connect Telegram" }).click();
  await expect(panel.getByRole("alert")).toHaveText("This Telegram account is connected to another LEO account.");

  await openAsMiniApp(page, initData(uniqueId()));
  await page.reload();
  await panel.getByRole("button", { name: "Connect Telegram" }).click();
  await expect(panel.getByText("Telegram is connected.")).toBeVisible();
  const status = await (await request.get(`${apiURL}/api/telegram/status`, { headers: account.headers })).json();
  expect(status.connected).toBe(true);
});

test("a Telegram-only account adds credentials before disconnecting", async ({ page, request }) => {
  const data = initData(uniqueId());
  await telegramAccount(request, data);
  const other = await emailAccount(request);
  await openAsMiniApp(page, data);
  await page.goto("/settings");
  await expect(page.getByText("Telegram account, no email")).toBeVisible();
  const panel = page.getByTestId("telegram-connection");
  await panel.getByRole("button", { name: "Disconnect Telegram" }).click();
  await expect(panel.getByRole("alert")).toContainText("Add an email and password before disconnecting");

  const form = page.getByTestId("add-credentials");
  const submit = form.getByRole("button", { name: "Add email and password" });
  await form.getByLabel("Email").fill(other.email);
  await form.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await form.getByLabel("Confirm password").fill("different-pass");
  await submit.click();
  await expect(form.getByRole("alert")).toBeVisible();
  await form.getByLabel("Confirm password").fill(PASSWORD);
  await submit.click();
  await expect(form.getByRole("alert")).toHaveText("An account with this email already exists.");

  const email = uniqueEmail();
  await form.getByLabel("Email").fill(email);
  await submit.click();
  await expect(page.getByText(email)).toBeVisible();
  await expect(form).toHaveCount(0);
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await panel.getByRole("button", { name: "Disconnect Telegram" }).click();
  await expect(panel.getByRole("button", { name: "Connect Telegram" })).toBeEnabled();
  const login = await request.post(`${apiURL}/api/auth/login`, { data: { email, password: PASSWORD } });
  expect(login.ok()).toBe(true);
});

test("expired sessions and failed checks are explained", async ({ page }) => {
  await openAsMiniApp(page, initData(uniqueId(), "en", 3 * 86400));
  await page.goto("/login");
  await expect(page.getByText("Your Telegram session has expired.")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();

  await openAsMiniApp(page, initData(uniqueId()));
  await page.route("**/api/telegram/webapp/status", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await page.unroute("**/api/telegram/webapp/status");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("mini-app-sign-in")).toBeVisible();
});

test("bot shelf choices reach the Mini App when it regains focus", async ({ page, request }) => {
  const chat = uniqueId();
  const data = initData(chat);
  const headers = await telegramAccount(request, data);
  const libraries = (await (await request.get(`${apiURL}/api/libraries`, { headers })).json()) as Array<{ id: string; name: string }>;
  const work = libraries.find((library) => library.name === "Work");
  const noteLibrary = async () => (await (await request.get(`${apiURL}/api/thoughts`, { headers })).json()).items[0].library_id;

  await openAsMiniApp(page, data);
  await page.goto("/thoughts");
  await page.waitForFunction(() => Boolean((window as unknown as { __tgEvents: Record<string, unknown> }).__tgEvents.activated));

  await webhook(request, { message: botMessage(chat, "Quarterly shelf plan") });
  let reply = await lastReply(request, chat);
  expect(reply.text).toContain("Choose a shelf");
  reply = await press(request, chat, reply, "Work");
  expect(reply.text).toBe("Saved to Work");
  expect(await noteLibrary()).toBe(work?.id);
  reply = await press(request, chat, reply, "Undo");
  expect(reply.text).toContain("Moved back to");
  expect(await noteLibrary()).not.toBe(work?.id);
  reply = await press(request, chat, reply, "Work");

  await page.evaluate(() => (window as unknown as { __tgEvents: Record<string, () => void> }).__tgEvents.activated());
  await expect(page.getByText("Quarterly shelf plan").first()).toBeVisible();

  await page.goto(new URL(button(reply, "Open").url ?? "").pathname);
  await expect(page).toHaveURL(/\/thoughts\/[0-9a-f-]{36}$/);
  await expect(page.locator("main")).toBeVisible();
  await expect.poll(() => page.locator("input, textarea").evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value).join(" "))).toContain("Quarterly shelf plan");
});
