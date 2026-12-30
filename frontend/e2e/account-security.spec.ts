import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const mailURL = process.env.SMTP_STUB_URL ?? "http://127.0.0.1:8767";
const PASSWORD = "TestPass123!";
const NEXT = "NewPass456!";

/** Runs SQL on the local test database only. */
function sql(statement: string, value = "") {
  const script = `
import sys, psycopg
with psycopg.connect("postgresql://leo:leo@localhost:5432/leo") as db:
    db.execute(sys.argv[1], (sys.argv[2],) if sys.argv[2] else None)
`;
  execFileSync(path.resolve("../backend/.venv/bin/python"), ["-c", script, statement, value]);
}

test.beforeAll(() => sql("DELETE FROM telegram_updates WHERE update_id < 0"));

async function account(request: APIRequestContext, language = "en") {
  const email = `sec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await request.post(`${apiURL}/api/auth/register`, { data: { email, password: PASSWORD, full_name: "Secure User" } });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const headers = { Authorization: `Bearer ${body.access_token}` };
  await request.post(`${apiURL}/api/auth/onboarding/complete`, { headers, data: { preferred_language: language } });
  return { email, headers, access: body.access_token as string, refresh: body.refresh_token as string };
}

async function open(page: Page, user: { access: string; refresh: string }) {
  await page.addInitScript(({ access, refresh }) => {
    if (window.sessionStorage.getItem("e2e.signed")) return;
    window.sessionStorage.setItem("e2e.signed", "1");
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, { access: user.access, refresh: user.refresh });
  await page.goto("/settings");
}

async function mail(request: APIRequestContext, to: string, pattern: RegExp) {
  let found = "";
  await expect
    .poll(async () => {
      const items = (await (await request.get(`${mailURL}/?to=${encodeURIComponent(to)}`)).json()) as { text: string; secure: boolean }[];
      found = items.at(-1)?.text.match(pattern)?.[0] ?? "";
      if (found) expect(items.at(-1)?.secure).toBe(true);
      return found;
    })
    .not.toBe("");
  return found;
}

const login = (request: APIRequestContext, email: string, password: string) =>
  request.post(`${apiURL}/api/auth/login`, { data: { email, password } });

test("forgot password sends a single-use link over SMTP", async ({ page, request }) => {
  const user = await account(request);
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/expires in 30 minutes/)).toBeVisible();

  const link = await mail(request, user.email, /http\S+reset-password#\S+/);
  await page.goto(link);
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).fill(NEXT);
  await page.getByLabel("Repeat new password").fill("different1");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  await page.getByLabel("Repeat new password").fill(NEXT);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText("Password updated. Sign in with the new password.")).toBeVisible();

  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.locator("input[type=password]:visible").fill(NEXT);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill("Another789!");
  await page.getByLabel("Repeat new password").fill("Another789!");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText("This reset link is invalid, expired or already used.")).toBeVisible();
  await page.getByRole("link", { name: "Request a new link" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test("forgot password shows the rate limit error in every language", async ({ page }) => {
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ detail: "x", code: "rate_limited" }) }),
  );
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Too many attempts. Please try again later.")).toBeVisible();
  await page.getByRole("combobox").selectOption("ru");
  await expect(page.getByText("Слишком много попыток. Попробуйте позже.")).toBeVisible();
  await page.getByRole("combobox").selectOption("uz");
  await expect(page.getByRole("button", { name: "Havola yuborish" })).toBeVisible();
});

test("changing the password keeps this session and ends others", async ({ page, request }) => {
  const user = await account(request);
  const other = await (await login(request, user.email, PASSWORD)).json();
  await open(page, user);
  const panel = page.getByTestId("password-settings");
  await panel.getByLabel("Current password").fill("wrong-password");
  await panel.getByLabel("New password", { exact: true }).fill(NEXT);
  await panel.getByLabel("Repeat new password").fill(NEXT);
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Incorrect password.");
  await panel.getByLabel("Current password").fill(PASSWORD);
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByRole("status")).toContainText("Other devices have been signed out.");

  expect((await request.get(`${apiURL}/api/auth/me`, { headers: { Authorization: `Bearer ${other.access_token}` } })).status()).toBe(401);
  await page.reload();
  await expect(panel.getByLabel("Current password")).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
});

test("a passwordless account sets a password after confirming a code", async ({ page, request }) => {
  const user = await account(request);
  sql("UPDATE users SET password_hash = NULL WHERE email = %s", user.email);
  await open(page, user);
  const panel = page.getByTestId("password-settings");
  await expect(panel.getByText("First confirm it is you.")).toBeVisible();
  await expect(panel.getByLabel("New password", { exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "Email me a code" }).click();
  const code = await mail(request, user.email, /\b\d{6}\b/);
  await panel.getByLabel("Confirmation code").fill(code === "000000" ? "111111" : "000000");
  await panel.getByLabel("New password", { exact: true }).fill(NEXT);
  await panel.getByLabel("Repeat new password").fill(NEXT);
  await panel.getByRole("button", { name: "Set password" }).click();
  await expect(panel.getByRole("alert")).toHaveText("The code is wrong or has expired.");
  await panel.getByLabel("Confirmation code").fill(code);
  await panel.getByRole("button", { name: "Set password" }).click();
  await expect(panel.getByRole("status")).toContainText("Password set.");
  await expect(panel.getByLabel("Current password")).toBeVisible();
  expect((await login(request, user.email, NEXT)).status()).toBe(200);
});

test("returning from Google opens the delete form", async ({ page, request }) => {
  const user = await account(request);
  await page.route("**/api/account/security", (route) =>
    route.fulfill({ json: { email: user.email, has_password: false, methods: ["google", "email"], google_confirmed: true } }),
  );
  await open(page, user);
  await page.goto("/settings?reauth=ok&for=delete");
  const panel = page.getByTestId("delete-account");
  await expect(panel.getByText("Confirmed with Google.")).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByTestId("password-settings").getByRole("button", { name: "Confirm with Google" })).toBeVisible();
});

test("deleting an account warns about shared libraries and needs the password", async ({ page, request }) => {
  const user = await account(request);
  const friend = await account(request);
  const library = await (await request.post(`${apiURL}/api/libraries`, { headers: user.headers, data: { name: "Team notes" } })).json();
  const invite = await (await request.post(`${apiURL}/api/libraries/${library.id}/invites`, { headers: user.headers, data: { role: "viewer" } })).json();
  expect((await request.post(`${apiURL}/api/invites/${invite.token}/accept`, { headers: friend.headers })).ok()).toBe(true);

  await open(page, user);
  const panel = page.getByTestId("delete-account");
  await panel.getByRole("button", { name: "Delete account…" }).click();
  await expect(panel.getByTestId("shared-warning")).toContainText("Team notes");
  await panel.getByRole("button", { name: "Cancel" }).click();
  await panel.getByRole("button", { name: "Delete account…" }).click();
  const submit = panel.getByRole("button", { name: "Delete permanently" });
  await panel.getByLabel("Password").fill("wrong-password");
  await panel.getByLabel(/will be deleted permanently/).check();
  await expect(submit).toBeDisabled();
  await panel.getByLabel(/these shared libraries/).check();
  await submit.click();
  await expect(panel.getByRole("alert")).toHaveText("Incorrect password.");
  await panel.getByLabel("Password").fill(PASSWORD);
  await submit.click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText("Your account has been deleted.")).toBeVisible();
  expect((await login(request, user.email, PASSWORD)).status()).toBe(401);
});

for (const [language, change, remove] of [
  ["ru", "Смена пароля", "Удаление аккаунта"],
  ["uz", "Parolni almashtirish", "Hisobni o‘chirish"],
] as const) {
  test(`account settings are localized in ${language}`, async ({ page, request }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page, await account(request, language));
    await expect(page.getByRole("heading", { name: change })).toBeVisible();
    await expect(page.getByRole("heading", { name: remove })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}
