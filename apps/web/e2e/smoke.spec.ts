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

test("navigation shows only live destinations, and each one loads", async ({ page }) => {
  await page.goto("/");
  // Live destinations beyond the home page (features.ts).
  // Wide headers show the primary nav; narrow ones collapse it into a menu.
  const primary = ["Explore", "Benchmarks", "Stack Builder", "Research", "For Publishers"];
  const primaryHrefs = ["/explore", "/benchmarks", "/builder", "/research", "/publishers"];
  const menu = page.getByRole("button", { name: "Open menu" });
  let links = page.getByRole("navigation", { name: "Primary" }).getByRole("link");
  let expected = primary;
  let expectedHrefs = primaryHrefs;
  if (await menu.isVisible()) {
    // The mobile menu also carries the secondary actions.
    await menu.click();
    links = page.getByRole("navigation", { name: "Mobile" }).getByRole("link");
    expected = [...primary, "Documentation", "Get early access"];
    expectedHrefs = [...primaryHrefs, "/docs", "/early-access"];
  }
  await expect(links).toHaveText(expected);
  const hrefs = await links.evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  expect(hrefs).toEqual(expectedHrefs);
  for (const href of hrefs) expect((await page.request.get(href!)).status(), href!).toBe(200);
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

test("the current section is marked in the header", async ({ page }) => {
  await page.goto("/explore");
  const menu = page.getByRole("button", { name: "Open menu" });
  if (await menu.isVisible()) {
    await menu.click();
    await expect(
      page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Explore" }),
    ).toHaveAttribute("aria-current", "page");
  } else {
    await expect(
      page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Explore" }),
    ).toHaveAttribute("aria-current", "page");
  }
});
