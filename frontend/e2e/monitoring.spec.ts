import { expect, test } from "@playwright/test";

test("browser errors are reported without their message", async ({ page }) => {
  await page.goto("/login?next=secret-token");
  await expect(page.locator("h1").first()).toBeVisible();
  const sent = page.waitForResponse((response) => response.url().endsWith("/api/client-errors"));
  await page.evaluate(() => {
    setTimeout(() => {
      throw new TypeError("private note text");
    });
  });
  const response = await sent;
  expect(response.status()).toBe(204);
  const body = response.request().postDataJSON();
  expect(body).toMatchObject({ kind: "TypeError", page: "login" });
  expect(JSON.stringify(body)).not.toMatch(/private|secret/);
});
