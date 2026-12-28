import { expect, test } from "@playwright/test";

test("Google button hides in Mini App, shows errors, and confirms password before linking", async ({ page }) => {
  await page.route("**/api/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok", google_oauth_configured: true, file_uploads_enabled: true }),
    }),
  );

  // Regular browser shows Continue with Google.
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();

  // Error query param shows clear message.
  await page.goto("/login?google_error=cancelled");
  await expect(page.getByText("Google sign-in was cancelled.")).toBeVisible();

  // Existing email account prompts for LEO password to link Google.
  await page.route("**/api/auth/google/pending", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ email: "ada@example.com" }),
    }),
  );
  await page.route("**/api/auth/google/link", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Invalid password" }),
    }),
  );
  await page.goto("/login?google=link");
  await expect(page.getByText("Confirm your LEO password")).toBeVisible();
  await expect(page.getByText("ada@example.com")).toBeVisible();
  const linkForm = page.locator("form").filter({ hasText: "Confirm and link Google" });
  await linkForm.locator('input[type="password"]').fill("wrong-pass");
  await linkForm.getByRole("button", { name: "Confirm and link Google" }).click();
  await expect(page.getByText("Incorrect LEO password.")).toBeVisible();

  // Inside Telegram Mini App, Google button is hidden.
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `
        window.Telegram = {
          WebApp: {
            initData: "query_id=test&user=%7B%22id%22%3A123%7D&auth_date=1700000000&hash=abc",
            ready: function () {},
            expand: function () {},
          },
        };
      `,
    }),
  );
  await page.route("**/api/auth/telegram", (route) =>
    route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "Not linked" }) }),
  );
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
});
