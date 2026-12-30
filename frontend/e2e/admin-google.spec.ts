import { expect, test } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const cors = { "access-control-allow-origin": "http://localhost:3000", "access-control-allow-credentials": "true" };

test("an admin Google callback without state is refused", async ({ request }) => {
  const response = await request.get(`${apiURL}/api/auth/google/callback?code=x&state=admin.forged`, { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toMatch(/\/admin\?google=denied$/);
});

test("Google sign-in, refusal and sign-out on /admin", async ({ page }) => {
  let signedIn = false;
  const seen: string[] = [];
  await page.route("**/api/admin/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "OPTIONS") return route.fallback();
    if (path.endsWith("/google/start")) {
      signedIn = true;
      return route.fulfill({ status: 302, headers: { location: "http://localhost:3000/admin" } });
    }
    seen.push(`${path} ${req.headers()["x-leo-admin"]}`);
    if (path.endsWith("/status")) return route.fulfill({ headers: cors, json: { configured: true, google: true, signed_in: signedIn } });
    if (path.endsWith("/logout")) {
      signedIn = false;
      return route.fulfill({ status: 204, headers: cors });
    }
    return route.fulfill({ status: 500, headers: cors, json: {} });
  });

  await page.goto("/admin?google=denied");
  await expect(page.getByText("No access.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByLabel("Authenticator code")).toBeVisible();
  await page.getByRole("combobox").selectOption("uz");
  await expect(page.getByText("Ruxsat yo‘q.")).toBeVisible();
  await page.getByRole("combobox").selectOption("ru");
  await expect(page.getByRole("button", { name: "Войти через Google" })).toBeVisible();
  await page.getByRole("combobox").selectOption("en");

  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(page.getByRole("tab", { name: "Users" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  expect(seen).toContain("/api/admin/logout 1");
  expect(seen.every((entry) => entry.endsWith(" 1"))).toBe(true);
});
