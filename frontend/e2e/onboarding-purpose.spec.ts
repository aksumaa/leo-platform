import { expect, test, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function signup(page: Page) {
  const email = `purpose-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.goto("/signup");
  await page.getByLabel(/Full name/i).fill("Purpose User");
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill("TestPass123!");
  await page.getByLabel(/Confirm password/i).fill("TestPass123!");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Create account/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  return email;
}

async function choose(page: Page, label: string) {
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What will you use LEO for?" })).toBeVisible();
  await page.getByText(label, { exact: true }).click();
  for (let step = 2; step < 5; step += 1) {
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(`${step + 1} / 5`)).toBeVisible();
  }
  await page.getByRole("button", { name: "Enter LEO" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function libraries(page: Page) {
  const token = await page.evaluate(() => window.localStorage.getItem("leo.access"));
  const response = await page.request.get(`${apiURL}/api/libraries`, { headers: { Authorization: `Bearer ${token}` } });
  return (await response.json()) as Array<{ id: string; name: string; visibility: string }>;
}

test("Personal memories shows the timeline and quick capture", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = await signup(page);
  await choose(page, "Personal memories");

  const block = page.getByTestId("memories-block");
  await expect(block).toBeVisible();
  await expect(page.getByTestId("study-block")).toHaveCount(0);
  const memories = (await libraries(page)).find((item) => item.name === "Memories");
  expect(memories?.visibility).toBe("private");

  await block.getByLabel("Text").fill("First day at the lake");
  const save = block.getByRole("button", { name: "Save memory" });
  // Keep the button clear of the fixed bottom navigation.
  await save.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await save.click();
  await expect(block.getByTestId("memory-timeline")).toContainText("First day at the lake");
  await block.getByTestId("memory-photo").setInputFiles({ name: "lake.png", mimeType: "image/png", buffer: PNG });
  await expect(block.getByText("Photo saved to your memories.")).toBeVisible();
  await expect(block.getByTestId("memory-timeline")).toContainText("lake.png");
  await expect(block.getByRole("link", { name: "Voice" })).toHaveAttribute("href", `/thoughts/new?type=voice&library=${memories?.id}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.evaluate(() => window.localStorage.clear());
  await page.goto("/login");
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill("TestPass123!");
  await page.getByRole("button", { name: /Sign In/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByTestId("memories-block")).toBeVisible();
  await expect(page.getByTestId("study-block")).toHaveCount(0);
});

test("Study shows study libraries, invites and the assistant", async ({ page }) => {
  await signup(page);
  await choose(page, "Study");

  const block = page.getByTestId("study-block");
  await expect(block).toBeVisible();
  await expect(page.getByTestId("memories-block")).toHaveCount(0);
  await expect(block.getByRole("link", { name: /Study group/ })).toContainText("Private");
  const study = (await libraries(page)).find((item) => item.name === "Study group");
  expect(study?.visibility).toBe("private");

  await block.getByRole("link", { name: "Invite friends" }).click();
  await expect(page.getByRole("button", { name: "Create invite link" })).toBeVisible();

  await page.goto("/dashboard");
  await block.getByLabel("Ask about your notes").fill("What is a thesis?");
  await block.getByRole("button", { name: "Ask" }).click();
  await expect(page).toHaveURL(/\/assistant\?q=What/);
});

test("Both shows both blocks and Settings changes it without touching data", async ({ page }) => {
  await signup(page);
  await choose(page, "Both");
  await expect(page.getByTestId("memories-block")).toBeVisible();
  await expect(page.getByTestId("study-block")).toBeVisible();
  const before = (await libraries(page)).map((item) => `${item.id}:${item.visibility}`).sort();

  await page.goto("/settings");
  const setting = page.getByTestId("purpose-setting");
  await expect(setting.getByRole("radio", { name: /Both/ })).toBeChecked();
  await setting.getByText("Study", { exact: true }).click();
  await expect(setting.getByText("Saved")).toBeVisible();
  expect((await libraries(page)).map((item) => `${item.id}:${item.visibility}`).sort()).toEqual(before);

  await page.goto("/dashboard");
  await expect(page.getByTestId("study-block")).toBeVisible();
  await expect(page.getByTestId("memories-block")).toHaveCount(0);
});

for (const [language, memories, study] of [
  ["ru", "Личные воспоминания", "Учёба"],
  ["uz", "Shaxsiy xotiralar", "O‘qish"],
] as const) {
  test(`purpose blocks are localized in ${language}`, async ({ page, request }) => {
    const email = `purpose-${Date.now()}-${language}@example.com`;
    const body = await (await request.post(`${apiURL}/api/auth/register`, { data: { email, password: "TestPass123!", full_name: "Locale" } })).json();
    await request.post(`${apiURL}/api/auth/onboarding/complete`, {
      headers: { Authorization: `Bearer ${body.access_token}` },
      data: { preferred_language: language },
    });
    await page.addInitScript(({ access, refresh }) => {
      window.localStorage.setItem("leo.access", access);
      window.localStorage.setItem("leo.refresh", refresh);
    }, { access: body.access_token, refresh: body.refresh_token });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: memories })).toBeVisible();
    await expect(page.getByRole("heading", { name: study, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
