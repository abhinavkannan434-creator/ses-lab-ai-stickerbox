import { expect, test } from "@playwright/test";

test("adult recovery inspects an existing queue job without sending another print", async ({page}) => {
  const id = "aa000000-0000-4000-8000-000000000001";
  const calls: string[] = [];
  await page.route("**/api/admin/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    calls.push(`${req.method()} ${path}`);
    const json = path.endsWith("/session") ? {authorized:true} :
      path.endsWith("/diagnostics") ? {platform:"linux",architecture:"arm64",printer:"test",asr:"test",cloud:"Disabled",history:"Off"} :
      path.endsWith("/history") ? {enabled:false,retentionMinutes:5,items:[]} :
      path.endsWith("/pending") ? {pending:{jobId:id,state:"queue_completed"}} :
      path.endsWith("/status") ? {state:"queue_completed",physicalOutputConfirmed:false,cupsId:17} : null;
    await route.fulfill({status:json ? 200 : 403,contentType:"application/json",body:JSON.stringify(json)});
  });
  await page.goto("/adult.html");
  await expect(page.locator("#resume-printer")).toBeVisible();
  await page.locator("#resume-printer").click();
  await expect(page.locator("#print-message")).toContainText("not confirmed");
  await expect(page.locator("#confirm-label")).toBeVisible();
  await expect(page.locator("#preview")).toBeHidden();
  await expect(page.locator("#submit-label")).toBeHidden();
  expect(calls.every(call=>call.startsWith("GET "))).toBe(true);
});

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

test("an unreviewed idea cannot reach preview or print and a reviewed idea recovers", async ({ page }) => {
  await page.goto("/");
  await page.locator("#idea").fill("a cat child@example.test");
  const refusal = page.waitForResponse(response => response.url().endsWith("/api/jobs") && response.status() === 422);
  await page.locator("#make").click();
  expect(await (await refusal).json()).toMatchObject({ error: { code: "not_approved" } });
  await expect(page.locator("#mock-print")).toBeHidden();
  await page.locator("#idea").fill("a cat");
  await page.locator("#make").click();
  await expect(page.locator("#mock-print")).toBeVisible();
  await expect(page.getByText("child@example.test", { exact: false })).toHaveCount(0);
});
