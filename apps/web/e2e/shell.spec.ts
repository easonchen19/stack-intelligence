import { expect, test } from "@playwright/test";

test("skip link moves focus to the main content", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("theme toggle switches theme and persists across reloads", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
});

/** Reads the theme attribute at DOMContentLoaded, i.e. before React hydrates. */
async function themeBeforeHydration(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __themeAtDCL: string | null }).__themeAtDCL =
        document.documentElement.getAttribute("data-theme");
    });
  });
  await page.goto("/");
  return page.evaluate(() => (window as unknown as { __themeAtDCL: string | null }).__themeAtDCL);
}

test("a saved theme is applied before first paint (no flash)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("si-theme", "dark"));
  expect(await themeBeforeHydration(page)).toBe("dark");
});

test.describe("with an OS dark-mode preference and no saved choice", () => {
  test.use({ colorScheme: "dark" });
  test("follows the OS preference before first paint", async ({ page }) => {
    expect(await themeBeforeHydration(page)).toBe("dark");
  });
});

test.describe("with an OS dark-mode preference and a saved light choice", () => {
  test.use({ colorScheme: "dark" });
  test("the saved choice wins", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("si-theme", "light"));
    expect(await themeBeforeHydration(page)).toBe("light");
  });
});

test("unknown routes return a 404 page", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page does not exist." })).toBeVisible();
});
