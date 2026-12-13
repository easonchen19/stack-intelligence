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

test("every link on the home page resolves and every button is named", async ({ page, request }) => {
  await page.goto("/");
  const hrefs = await page
    .locator("a[href]")
    .evaluateAll((links) =>
      links.map((a) => (a as HTMLAnchorElement).getAttribute("href")!).filter((h) => h.startsWith("/")),
    );
  for (const href of new Set(hrefs)) {
    const res = await request.get(href.split("#")[0] || "/");
    expect(res.status(), `link ${href}`).toBe(200);
  }
  for (const button of await page.getByRole("button").all()) {
    expect((await button.getAttribute("aria-label")) ?? (await button.textContent())?.trim()).toBeTruthy();
  }
});

test("navigation shows only live destinations", async ({ page }) => {
  await page.goto("/");
  // Nothing beyond the home page is live yet, so no primary nav or menu is rendered.
  await expect(page.getByRole("navigation", { name: "Primary" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveCount(0);
});

for (const path of ["/", "/builder?example=deep-research", "/dev/components"]) {
  test(`no duplicate element ids on ${path}`, async ({ page }) => {
    await page.goto(path);
    const duplicates = await page.evaluate(() => {
      const seen = new Map<string, number>();
      for (const el of document.querySelectorAll("[id]")) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
      return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
    });
    expect(duplicates).toEqual([]);
  });
}
