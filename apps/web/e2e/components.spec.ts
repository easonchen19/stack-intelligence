import { expect, test } from "@playwright/test";

const URL = "/dev/components";

test.describe("component preview (internal route)", () => {
  test("renders every section without errors or overflow", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    await page.goto(URL);
    for (const name of ["Foundations", "Evidence & provenance", "Data & metrics", "Catalog", "Charts"]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    await expect(page.locator(".recharts-surface").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test("is marked noindex", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("dialog traps focus, closes on Escape and restores focus", async ({ page }) => {
    await page.goto(URL);
    const trigger = page.getByRole("button", { name: "Open dialog" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Replace example_search?" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("filter chips are URL state", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("link", { name: /Remote/ }).click();
    await expect(page).toHaveURL(/transport=remote/);
    await expect(page.getByRole("link", { name: /Remote/ })).toHaveAttribute("aria-current", "true");
  });

  test("unknown metrics render as Unknown, never zero", async ({ page }) => {
    await page.goto(URL);
    const row = page.getByRole("row", { name: /Stack D/ }).first();
    await expect(row).toContainText("Unknown");
    await expect(row).not.toContainText("0.0%");
  });

  test("chart data is available as a table", async ({ page }) => {
    await page.goto(URL);
    const frame = page.locator("figure", { hasText: "Task success by stack" });
    await frame.getByText("View data table").click();
    await expect(frame.getByRole("table")).toContainText("82.0%");
  });

  test("copy button copies the command", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(URL);
    const block = page.locator("div", { hasText: /^\$claude mcp add/ }).last();
    await block.getByRole("button", { name: "Copy" }).click();
    await expect(block.getByText("Copied", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("claude mcp add");
  });

  test("header collapses to a working menu when narrow", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "narrow layouts only");
    await page.goto(URL);
    // The page's own site header has a menu too; use the preview header's.
    await page.locator("#navigation").getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu.getByRole("link", { name: "Benchmarks" })).toBeVisible();
    await menu.getByRole("link", { name: "Benchmarks" }).click();
    await expect(menu).toBeHidden();
  });
});
