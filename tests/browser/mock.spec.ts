import { expect, test } from "@playwright/test";

test("type an approved idea, inspect preview and manually simulate one print", async ({ page, baseURL }, info) => {
  const offsite: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (/^https?:$/.test(url.protocol) && url.origin !== baseURL) {
      offsite.push(url.origin);
      return route.abort();
    }
    return route.continue();
  });
  const layout = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await page.goto("/");
  await layout();
  await page.locator("#idea").fill("a cat");
  if (info.project.use.hasTouch) await page.locator("#make").tap();
  else await page.locator("#make").press("Enter");
  await expect(page.locator("#mock-print")).toBeVisible();
  await layout();
  page.once("dialog", async (dialog) => { await dialog.accept(); });
  const printed = page.waitForResponse((response) =>
    response.request().method() === "POST" && /\/api\/jobs\/[^/]+\/print$/.test(response.url()));
  await page.locator("#mock-print").click();
  const result = await printed;
  expect(result.status()).toBe(201);
  expect((await result.json()).physicalOutput).toBe(false);
  await expect(page.locator("#start-again")).toBeVisible();
  await page.locator("#start-again").click();
  await expect(page.locator("#idea")).toBeEmpty();
  expect(offsite).toEqual([]);
});
