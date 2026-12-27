import { expect, test, type Page, type Route } from "@playwright/test";

const TIMEOUT_MS = 31_000;

function uniqueEmail(): string {
  return `timeout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function fillSignup(page: Page, email: string) {
  await page.getByLabel(/Full name/i).fill("Timeout User");
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill("TestPass123!");
  await page.getByLabel(/Confirm password/i).fill("TestPass123!");
  await page.getByRole("checkbox").check();
}

/** Holds the first matching request open and lets later ones through. */
async function hangOnce(page: Page, pattern: string, method = "POST") {
  const held: Route[] = [];
  let calls = 0;
  await page.route(pattern, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    calls += 1;
    if (calls === 1) {
      held.push(route);
      return;
    }
    await route.fallback();
  });
  return {
    calls: () => calls,
    release: async () => {
      await Promise.all(held.map((route) => route.abort().catch(() => undefined)));
    },
  };
}

async function expire(page: Page, hang: { calls: () => number }) {
  await expect.poll(hang.calls).toBe(1);
  await page.clock.fastForward(TIMEOUT_MS);
}

test("signup timeout shows an error and retry continues to onboarding", async ({ page }) => {
  await page.clock.install();
  const hang = await hangOnce(page, "**/api/auth/register");
  await page.goto("/signup");
  await fillSignup(page, uniqueEmail());
  await page.getByRole("button", { name: /Create account/i }).click();
  await expire(page, hang);

  const alert = page.getByRole("alert").filter({ hasText: "took too long" });
  await expect(alert).toBeVisible();
  await expect(page.getByRole("button", { name: /Create account/i })).toBeEnabled();
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await hang.release();
});

test("timeout message is localized", async ({ page }) => {
  await page.clock.install();
  const hang = await hangOnce(page, "**/api/auth/login");
  await page.goto("/login");
  await page.locator("select").selectOption("ru");
  await page.locator('input[type="email"]').fill(uniqueEmail());
  await page.locator('input[type="password"]').fill("TestPass123!");
  await page.locator('button[type="submit"]').click();
  await expire(page, hang);
  await expect(page.getByRole("button", { name: "Повторить" })).toBeVisible();
  await page.locator("select").selectOption("uz");
  await expect(page.getByRole("button", { name: "Qayta urinish" })).toBeVisible();
  await hang.release();
});

test("onboarding, workspace actions, and session restore recover from timeouts", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/signup");
  await fillSignup(page, uniqueEmail());
  await page.getByRole("button", { name: /Create account/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  const step = await hangOnce(page, "**/api/auth/me", "PATCH");
  await page.getByRole("button", { name: "Continue" }).click();
  await expire(page, step);
  await page.getByRole("alert").filter({ hasText: "took too long" }).getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("2 / 5")).toBeVisible();
  await step.release();
  await page.unroute("**/api/auth/me");

  for (let index = 2; index < 5; index += 1) {
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(`${index + 1} / 5`)).toBeVisible();
  }
  await page.getByRole("button", { name: "Enter LEO" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto("/libraries");
  await page.getByRole("button", { name: /New library/i }).first().click();
  await page.locator("main form input").first().fill("Retry library");
  const create = await hangOnce(page, "**/api/libraries");
  await page.locator('main form button[type="submit"]').click();
  await expire(page, create);
  const banner = page.locator("[data-timeout-notice]");
  await expect(banner).toContainText("took too long");
  await banner.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Retry library" })).toBeVisible();
  await create.release();

  const session = await hangOnce(page, "**/api/auth/me", "GET");
  await page.reload();
  await expire(page, session);
  await expect(page.getByText("Could not restore your session")).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Retry library" })).toBeVisible();
  await session.release();
});

test("onboarding Continue shows loading and recovers from a server error", async ({ page }) => {
  await page.goto("/signup");
  await fillSignup(page, uniqueEmail());
  await page.getByRole("button", { name: /Create account/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/api/auth/me", async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    calls += 1;
    if (calls > 1) return route.fallback();
    await gate;
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Unavailable" }) });
  });

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Saving" })).toBeDisabled();
  release();
  const alert = page.getByRole("alert").filter({ hasText: "Could not save" });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("2 / 5")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What do you want to use LEO for?" })).toBeVisible();
});
