import { expect, test } from "@playwright/test";

test("home renders without errors or horizontal overflow", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/");
  await expect(page).toHaveTitle(/Stack Intelligence/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Better agents start with better tools.");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("foundation build exposes no nonfunctional links or buttons", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("a, button")).toHaveCount(0);
});
