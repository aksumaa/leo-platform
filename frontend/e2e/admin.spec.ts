import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
// Local test values from playwright.config.ts.
const ADMIN_EMAIL = "admin@example.com";
const ADMIN_PASSWORD = "e2e-only-admin-password";
const TOTP_KEY = "12345678901234567890";

function totp(step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", TOTP_KEY).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function signIn(page: Page, password: string, code: string) {
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Authenticator code").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function confirm(page: Page, action: string) {
  await page.getByRole("button", { name: action, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

test("admin setup page generates a 2FA secret locally", async ({ page }) => {
  await page.route("**/api/admin/status", (route) => route.fulfill({ json: { configured: false } }));
  await page.goto("/admin");
  await expect(page.getByText("The admin panel is off")).toBeVisible();
  await page.getByRole("button", { name: "Generate a 2FA secret" }).click();
  await expect(page.locator("code")).toHaveText(/^[A-Z2-7]{32}$/);
});

test("admin signs in with 2FA, manages a user, and signs out", async ({ page, request, browser }) => {
  const email = `admin-e2e-${Date.now()}@example.com`;
  const password = "TestPass123!";
  const created = await request.post(`${apiURL}/api/auth/register`, { data: { email, password, full_name: "Managed User" } });
  const session = await created.json();
  const headers = { Authorization: `Bearer ${session.access_token}` };
  await request.post(`${apiURL}/api/auth/onboarding/complete`, { headers, data: { preferred_language: "en", libraries: ["Work"] } });
  const { referral_code: code } = await (await request.get(`${apiURL}/api/coins`, { headers })).json();
  const friend = `friend-${Date.now()}@example.com`;
  const invited = await request.post(`${apiURL}/api/auth/register`, {
    headers: { "X-Referral-Code": code },
    data: { email: friend, password, full_name: "Friend" },
  });
  await request.post(`${apiURL}/api/thoughts`, { headers, data: { title: "Private title", content: "Private body" } });
  await request.get(`${apiURL}/api/search?q=private`, { headers });
  const shelf = await (await request.post(`${apiURL}/api/libraries`, { headers, data: { name: "Reported shelf", visibility: "public", confirm_public: true } })).json();
  const reason = `Spam ${Date.now()}`;
  const reported = await request.post(`${apiURL}/api/libraries/${shelf.id}/report`, {
    headers: { Authorization: `Bearer ${(await invited.json()).access_token}` },
    data: { reason },
  });
  expect(reported.status()).toBe(201);

  await page.goto("/admin");
  await signIn(page, "wrong-password-value", "000000");
  await expect(page.getByText(/Wrong email, password or code/)).toBeVisible();

  // Each code works once, so a quick rerun may need the next one.
  const step = Math.floor(Date.now() / 30_000);
  const usersTab = page.getByRole("tab", { name: "Users" });
  await signIn(page, ADMIN_PASSWORD, totp(step));
  await expect(usersTab.or(page.getByText(/Wrong email/))).toBeVisible();
  if (!(await usersTab.isVisible())) await signIn(page, ADMIN_PASSWORD, totp(step + 1));

  await expect(page.getByText("Active in 7 days")).toBeVisible();
  await expect(page.getByText("Feature usage")).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Reports" }).click();
  const report = page.getByRole("listitem").filter({ hasText: reason });
  await expect(report).toContainText("Reported shelf");
  await expect(report).toContainText(friend);
  await report.getByRole("button", { name: email }).click();
  await expect(page.getByRole("heading", { name: "Managed User" })).toBeVisible();
  await page.getByRole("button", { name: /Back to users/ }).click();
  await expect(report).toBeVisible();
  await page.route("**/resolve", (route) => route.fulfill({ status: 500, json: {} }), { times: 1 });
  await report.getByRole("button", { name: "Resolve" }).click();
  await expect(report.getByRole("button", { name: "Resolve" })).toBeEnabled();
  await report.getByRole("button", { name: "Resolve" }).click();
  await expect(page.getByText("Report resolved.")).toBeVisible();
  await expect(report).toHaveCount(0);
  await page.getByRole("button", { name: "Resolved", exact: true }).click();
  await expect(report).toContainText("Resolved a report");
  await expect(report.getByRole("button", { name: "Resolve" })).toHaveCount(0);
  await usersTab.click();

  await page.getByLabel("Search by email or name").fill("nobody-matches-this");
  await expect(page.getByText("No users found.")).toBeVisible();
  await page.getByLabel("Search by email or name").fill(email);
  await page.getByRole("button", { name: new RegExp(email) }).click();
  await expect(page.getByRole("heading", { name: "Managed User" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Search" })).toBeVisible();
  await expect(page.getByText(/Private (title|body)/)).toHaveCount(0);

  // New users start on a Pro trial.
  await confirm(page, "Remove Pro");
  await confirm(page, "Grant Pro");
  await expect(page.getByRole("button", { name: "Remove Pro" })).toBeVisible();

  const coins = page.getByTestId("admin-coins");
  await expect(coins.getByTestId("admin-balance")).toHaveText("5");
  await expect(coins.getByText(`${email} → ${friend}`)).toBeVisible();
  await coins.getByLabel(/Amount/).fill("-50");
  await expect(coins.getByRole("button", { name: "Adjust balance" })).toBeDisabled();
  await coins.getByLabel(/Reason/).fill("Contest prize");
  const adjust = async () => {
    await coins.getByRole("button", { name: "Adjust balance" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Apply" }).click();
  };
  await adjust();
  await expect(coins.getByText("You do not have enough coins.")).toBeVisible();
  await coins.getByLabel(/Amount/).fill("145");
  await adjust();
  await expect(coins.getByTestId("admin-balance")).toHaveText("150");
  await expect(coins.getByRole("listitem").filter({ hasText: "Contest prize" })).toContainText("+145");
  await confirm(page, "Block user");
  await expect(page.getByRole("button", { name: "Unblock user" })).toBeVisible();

  const other = await browser.newPage();
  await other.goto("/login");
  await other.getByLabel(/^Email/i).fill(email);
  await other.getByLabel(/^Password/i).fill(password);
  await other.getByRole("button", { name: /Sign In/i }).click();
  await expect(other.getByText("This account has been blocked.")).toBeVisible();
  await other.close();

  await page.getByRole("button", { name: /Back to users/ }).click();
  await page.getByLabel("Show").selectOption("blocked");
  const row = page.getByRole("button", { name: new RegExp(email) });
  await expect(row).toContainText("Blocked");
  await expect(row).toContainText("Pro");

  await page.setViewportSize({ width: 360, height: 740 });
  await expect(row).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await row.click();
  await confirm(page, "Unblock user");
  await confirm(page, "Remove Pro");
  await expect(page.getByRole("button", { name: "Grant Pro" })).toBeVisible();
  const login = await (await request.post(`${apiURL}/api/auth/login`, { data: { email, password } })).json();

  const member = await browser.newPage();
  await member.addInitScript(({ access, refresh }) => {
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
  }, { access: login.access_token, refresh: login.refresh_token });
  await member.goto("/coins");
  await expect(member.getByTestId("coin-plan")).toHaveText("Free");
  await expect(member.getByTestId("meter-assistant")).toContainText("3 of 3 left");
  await member.getByRole("button", { name: "Get Pro" }).dblclick();
  await expect(member.getByTestId("coin-balance")).toHaveText("100 coins");
  await expect(member.getByTestId("coin-plan")).toContainText("Pro until");
  await expect(member.getByTestId("meter-assistant")).toContainText("20 of 20 left");
  await member.getByRole("button", { name: "Get Pro" }).click();
  await expect(member.getByTestId("coin-balance")).toHaveText("50 coins");
  await expect(member.getByRole("button", { name: "Get Pro" })).toBeDisabled();
  await expect(member.getByText("You have used both Pro exchanges this month.")).toBeVisible();
  await member.close();

  const reportedError = await request.post(`${apiURL}/api/client-errors`, { data: { kind: "RangeError", page: "search", frame: "e2e.js:1:2" } });
  expect(reportedError.status()).toBe(204);
  await page.getByRole("tab", { name: "Errors" }).click();
  await expect(page.getByText("RangeError /search e2e.js:1:2")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.route("**/api/admin/errors", (route) => route.fulfill({ json: { last_day: 0, last_week: 0, items: [] } }));
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("No errors in the last 7 days.")).toBeVisible();

  await page.getByRole("tab", { name: "Coins" }).click();
  await expect(page.getByText("Coins held by users")).toBeVisible();
  await expect(page.getByText(`${email} → ${friend}`)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: new RegExp(email) }).click();
  await expect(page.getByTestId("admin-balance")).toHaveText("50");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await page.getByRole("tab", { name: "Admin log" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Unblocked user · ${email}` })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `Resolved a report · ${email}` })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `Adjusted coins · ${email}` })).toBeVisible();

  await page.getByRole("combobox").selectOption("ru");
  await expect(page.getByRole("tab", { name: "Журнал админа" })).toBeVisible();
  await page.getByRole("combobox").selectOption("uz");
  await expect(page.getByRole("tab", { name: "Admin jurnali" })).toBeVisible();
  await page.getByRole("combobox").selectOption("en");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Authenticator code")).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("leo.admin", "stale"));
  await page.reload();
  await expect(page.getByText("Your admin session ended. Sign in again.")).toBeVisible();
});
