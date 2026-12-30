import { expect, test } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";

const messages = {
  en: "Too many attempts. Please try again later.",
  ru: "Слишком много попыток. Попробуйте позже.",
  uz: "Urinishlar juda ko‘p. Keyinroq qayta urinib ko‘ring.",
};

test("repeated failed sign-ins show a translated limit message", async ({ page, request }) => {
  const email = `limit-${Date.now()}@example.com`;
  for (let i = 0; i < 10; i += 1) {
    const response = await request.post(`${apiURL}/api/auth/login`, { data: { email, password: "wrong-password" } });
    expect(response.status()).toBe(401);
  }
  for (const [locale, message] of Object.entries(messages)) {
    await page.goto("/login");
    await page.evaluate((value) => {
      window.localStorage.setItem("leo.preferences", JSON.stringify({ theme: "light", locale: value }));
    }, locale);
    await page.reload();
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill("wrong-password");
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(message)).toBeVisible();
  }
});
