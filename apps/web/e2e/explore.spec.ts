import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Catalog explorer journeys against the synthetic fixture
 * (data/fixtures/catalog-fixture.json). Requires E2E_DATABASE_URL.
 */
test.skip(!process.env.E2E_DATABASE_URL, "Set E2E_DATABASE_URL to a local Postgres to run catalog tests");

test.describe("explore", () => {
  test("lists servers with documented-first ordering and hides deprecated ones", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { level: 1, name: "MCP servers and tools" })).toBeVisible();
    const results = page.getByTestId("results-count");
    await expect(results).toContainText("4 servers");
    const titles = page.getByTestId("server-row").getByRole("heading");
    // Servers with observed tools come first (ties broken by name).
    await expect(titles.nth(0)).toHaveText("Example Notes Database");
    await expect(titles.nth(1)).toHaveText("Example Search");
    await expect(page.getByText("Example Legacy Crawler")).toHaveCount(0);
  });

  test("search, filters and URL state compose", async ({ page }) => {
    await page.goto("/explore");
    await page.getByRole("searchbox", { name: /search/i }).fill("database");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/q=database/);
    await expect(page.getByTestId("results-count")).toContainText("1 server");
    await expect(page.getByText("Example Notes Database").first()).toBeVisible();

    await page.goto("/explore?conn=local");
    await expect(page.getByTestId("results-count")).toContainText("1 server");
    await expect(page.getByText("Example Local Files").first()).toBeVisible();

    await page.goto("/explore?deprecated=1");
    await expect(page.getByTestId("results-count")).toContainText("5 servers");
  });

  test("the io.github. namespace scheme is not a search match", async ({ page }) => {
    // io.github.example-user/local-files mentions GitHub only through its namespace.
    await page.goto("/explore?q=github");
    await expect(page.getByText("Example Local Files")).toHaveCount(0);
    // Its own name still matches.
    await page.goto("/explore?q=example-user");
    await expect(page.getByText("Example Local Files").first()).toBeVisible();
  });

  test("empty results explain themselves", async ({ page }) => {
    await page.goto("/explore?q=zzzz-no-such-thing");
    await expect(page.getByText(/No servers match/i)).toBeVisible();
  });

  test("tools view lists observed tools", async ({ page }) => {
    await page.goto("/explore?view=tools");
    await expect(page.getByTestId("results-count")).toContainText("4 tools");
    await expect(page.getByRole("link", { name: "web_search" }).first()).toBeVisible();
  });

  test("server → tool → start a stack", async ({ page }) => {
    await page.goto("/explore/com.example/search");
    await expect(page.getByRole("heading", { level: 1, name: "Example Search" })).toBeVisible();
    await expect(page.getByText("Illustrative data, not measured").first()).toBeVisible();
    await page.getByRole("link", { name: "web_search" }).first().click();
    await expect(page).toHaveURL(/\/tools\/com\.example\/search\/web_search$/);
    await expect(page.getByRole("heading", { level: 1, name: "web_search" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "query", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Start a stack with this tool" }).click();
    await expect(page).toHaveURL(/\/builder\?add=/);
    // The server is pinned with just that tool selected.
    const pick = page.locator('[data-testid="stack-pick"][data-server="com.example/search"]');
    await expect(pick).toBeVisible();
    await expect(pick.getByRole("list", { name: "Tools on Example Search" })).toContainText("web_searchselected");
    await expect(pick.getByRole("list", { name: "Tools on Example Search" })).toContainText("fetch_pagenot selected");
  });

  test("servers without observed tools say why", async ({ page }) => {
    await page.goto("/explore/io.github.example-user/local-files");
    await expect(page.getByText(/runs locally/)).toBeVisible();
    await page.goto("/explore/org.example/research-papers");
    await expect(page.getByText(/approved discovery list/)).toBeVisible();
  });

  test("capability pages group implementations", async ({ page }) => {
    await page.goto("/capabilities");
    await page.getByRole("link", { name: /^Database/ }).click();
    await expect(page).toHaveURL(/\/capabilities\/database$/);
    await expect(page.getByText("Functional similarity is not interchangeability")).toBeVisible();
    await expect(page.getByRole("link", { name: "query_rows" })).toBeVisible();
  });

  test("unknown records 404 with noindex", async ({ page }) => {
    for (const path of ["/explore/com.example/nope", "/tools/com.example/search/nope", "/capabilities/nope"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(/does not exist/i);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    }
  });

  test("no horizontal overflow", async ({ page }) => {
    for (const path of ["/explore", "/explore/com.example/notes-db", "/tools/com.example/search/web_search"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});

for (const theme of ["dark", "light"] as const) {
  for (const path of [
    "/explore",
    "/explore/com.example/notes-db",
    "/tools/com.example/search/web_search",
    "/capabilities/web-search",
  ]) {
    test(`catalog: no WCAG A/AA violations on ${path} (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("si-theme", t), theme);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}
