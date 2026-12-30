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
  const headers = { Authorization: `Bearer ${(await created.json()).access_token}` };
  await request.post(`${apiURL}/api/thoughts`, { headers, data: { title: "Private title", content: "Private body" } });
  await request.get(`${apiURL}/api/search?q=private`, { headers });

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
  await usersTab.click();

  await page.getByLabel("Search by email or name").fill("nobody-matches-this");
  await expect(page.getByText("No users found.")).toBeVisible();
  await page.getByLabel("Search by email or name").fill(email);
  await page.getByRole("button", { name: new RegExp(email) }).click();
  await expect(page.getByRole("heading", { name: "Managed User" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Search" })).toBeVisible();
  await expect(page.getByText(/Private (title|body)/)).toHaveCount(0);

  await confirm(page, "Grant Pro");
  await expect(page.getByRole("button", { name: "Remove Pro" })).toBeVisible();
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
  expect((await request.post(`${apiURL}/api/auth/login`, { data: { email, password } })).status()).toBe(200);

  await page.getByRole("tab", { name: "Admin log" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Unblocked user · ${email}` })).toBeVisible();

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
