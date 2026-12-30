import { expect, test } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";

test("legal drafts open from the landing footer in every language", async ({ page }) => {
  await page.goto("/");
  await page.locator("footer").getByRole("link", { name: "Privacy policy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy policy");
  await expect(page.getByTestId("legal-draft")).toContainText("Draft");
  await expect(page.locator("main")).toContainText("OpenAI");

  const language = page.locator("select").first();
  await language.selectOption("ru");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Политика конфиденциальности");
  await language.selectOption("uz");
  await expect(page.getByTestId("legal-draft")).toContainText("Qoralama");

  await page.locator("footer").getByRole("link", { name: "Foydalanish shartlari" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Foydalanish shartlari");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Foydalanish shartlari");
});

test("legal links keep the signup form and fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => window.localStorage.setItem("leo.preferences", JSON.stringify({ theme: "dark", locale: "ru" })));
  await page.goto("/signup");
  await page.locator('input[type="email"]').fill("keep@example.com");
  const [tab] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link", { name: "Условия использования" }).click()]);
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Условия использования");
  await expect(page.locator('input[type="email"]')).toHaveValue("keep@example.com");
  for (const path of ["/privacy", "/terms"]) {
    await page.goto(path);
    await expect(page.getByTestId("legal-draft")).toContainText("Черновик");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

test("settings link to the legal drafts", async ({ page, request }) => {
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email: `legal-${Date.now()}@example.com`, password: "TestPass123!", full_name: "Legal User" },
  });
  const body = await response.json();
  await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers: { Authorization: `Bearer ${body.access_token}` },
    data: { preferred_language: "en" },
  });
  await page.addInitScript(({ access, refresh }) => {
    window.localStorage.setItem("leo.access", access);
    window.localStorage.setItem("leo.refresh", refresh);
    window.localStorage.setItem("leo.remember", "1");
  }, { access: body.access_token, refresh: body.refresh_token });
  await page.goto("/settings");
  await page.getByRole("link", { name: "Terms of use" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms of use");
});
