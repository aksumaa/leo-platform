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
  await page.goto("/login");
  for (const [locale, message] of Object.entries(messages)) {
    await page.getByRole("combobox").selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill("wrong-password");
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(message)).toBeVisible();
  }
});
