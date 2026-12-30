import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";
async function account(request: APIRequestContext, page: Page, language = "en") {
  const email = `pages-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await request.post(`${apiURL}/api/auth/register`, {
    data: { email, password: "TestPass123!", full_name: "Mobile Tester" },
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  const headers = { Authorization: `Bearer ${body.access_token}` };
  await request.post(`${apiURL}/api/auth/onboarding/complete`, {
    headers,
    data: { preferred_language: language, libraries: ["Work"] },
  });
  await page.addInitScript(
    ({ access, refresh, locale }) => {
      window.localStorage.setItem("leo.access", access);
      window.localStorage.setItem("leo.refresh", refresh);
      window.localStorage.setItem("leo.remember", "1");
      if (!window.sessionStorage.getItem("pages-prefs")) {
        window.localStorage.setItem("leo.preferences", JSON.stringify({ theme: "light", locale }));
        window.sessionStorage.setItem("pages-prefs", "1");
      }
    },
    { access: body.access_token, refresh: body.refresh_token, locale: language },
  );
  return headers;
}

test("older notes load on demand and open from search", async ({ page, request }) => {
  const headers = await account(request, page);
  const create = async (title: string) => {
    const response = await request.post(`${apiURL}/api/thoughts`, { headers, data: { title, content: "Body" } });
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  };
  const oldest = await create("Zeppelin archive");
  for (let batch = 0; batch < 10; batch += 1) {
    await Promise.all(Array.from({ length: 10 }, (_, index) => create(`Entry ${batch * 10 + index}`)));
  }

  await page.goto("/thoughts");
  const main = page.locator("main");
  const more = main.getByRole("button", { name: "Show more" });
  await expect(more).toBeVisible();
  await expect(main.getByText("Zeppelin archive")).toHaveCount(0);
  await more.click();
  await expect(main.getByText("Zeppelin archive")).toBeVisible();
  await expect(more).toHaveCount(0);

  await page.goto("/search?q=xqzvbnm");
  await expect(main.getByText("No matching results.")).toBeVisible();
  await main.locator("form input").fill("zeppelin");
  await main.locator("form input").press("Enter");
  await main.getByRole("link", { name: /Zeppelin archive/ }).click();
  await expect(page).toHaveURL(new RegExp(`/thoughts/${oldest}$`));
  await expect(main.getByLabel("Title")).toHaveValue("Zeppelin archive");
});
