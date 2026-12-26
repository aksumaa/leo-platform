import { expect, test } from "@playwright/test";

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function completeOnboarding(page: import("@playwright/test").Page) {
  await expect(page).toHaveURL(/\/onboarding/);
  for (let step = 1; step < 5; step += 1) {
    await page.getByRole("button", { name: /Continue|Далее|Davom etish/i }).click();
  }
  await page.getByRole("button", { name: /Enter LEO|Войти в LEO|LEO ga kirish/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test("signup, dashboard, reload, logout, login, dashboard", async ({ page }) => {
  const email = uniqueEmail();
  const password = "TestPass123!";

  await page.goto("/signup");
  await page.getByLabel(/Full name|Полное имя|To'liq ism/i).fill("E2E User");
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill(password);
  await page.getByLabel(/Confirm password|Подтвердите пароль|Parolni tasdiqlang/i).fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Create account|Создать аккаунт|Hisob yaratish/i }).click();

  await completeOnboarding(page);
  await expect(page.getByRole("link", { name: /^Home$|^Главная$|^Bosh sahifa$/i })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: /^Home$|^Главная$|^Bosh sahifa$/i })).toBeVisible();

  await page.locator("aside").getByRole("button", { name: /Log out|Выйти|Chiqish/i }).click();
  await expect(page).not.toHaveURL(/\/dashboard/);

  await page.goto("/login");
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill(password);
  await page.getByRole("button", { name: /Sign In|Войти|Kirish/i }).click();

  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: /^Home$|^Главная$|^Bosh sahifa$/i })).toBeVisible();
});

test("still reaches onboarding when a workspace API fails after signup", async ({ page }) => {
  const email = uniqueEmail();
  const password = "TestPass123!";

  await page.route("**/api/books", (route) => {
    void route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "Books unavailable" }) });
  });

  await page.goto("/signup");
  await page.getByLabel(/Full name|Полное имя|To'liq ism/i).fill("E2E User");
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill(password);
  await page.getByLabel(/Confirm password|Подтвердите пароль|Parolni tasdiqlang/i).fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Create account|Создать аккаунт|Hisob yaratish/i }).click();

  await expect(page).toHaveURL(/\/onboarding/);
});