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
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
});

test("saved light theme is applied before first paint (no flash)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("si-theme", "light"));
  // Capture the attribute as early as the DOM exists, before React hydrates.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __themeAtDCL: string | null }).__themeAtDCL =
        document.documentElement.getAttribute("data-theme");
    });
  });
  await page.goto("/");
  const early = await page.evaluate(() => (window as unknown as { __themeAtDCL: string | null }).__themeAtDCL);
  expect(early).toBe("light");
});

test("unknown routes return a 404 page", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page does not exist." })).toBeVisible();
});
