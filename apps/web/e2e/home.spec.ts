import { expect, test } from "@playwright/test";
import snapshot from "../src/content/registry-snapshot.json" with { type: "json" };

const fmt = (n: number) => n.toLocaleString("en-US");

test.describe("homepage", () => {
  test("hero explains the product and offers the intent form above the fold", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Better agents start with better tools.");
    const intent = page.getByRole("textbox", { name: "What are you building?" });
    await expect(intent).toBeVisible();
    const box = await intent.boundingBox();
    expect(box && box.y + box.height).toBeLessThan(page.viewportSize()!.height + 200);
  });

  test("submitting an objective carries it to the Stack Builder", async ({ page }) => {
    await page.goto("/");
    const objective = "An agent that monitors competitor pricing pages every week.";
    await page.getByRole("textbox", { name: "What are you building?" }).fill(objective);
    await page.getByRole("button", { name: "Find my stack" }).click();
    await expect(page).toHaveURL(/\/builder\?intent=/);
    await expect(page.getByRole("textbox", { name: "What should your agent do?" })).toHaveValue(objective);
  });

  test("an empty objective is not submitted", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Find my stack" }).click();
    await expect(page).toHaveURL(/\/$|\/#?$/);
  });

  test("example chips fill the form, then carry the example to the builder", async ({ page }) => {
    await page.goto("/");
    const chip = page.getByRole("button", { name: "Company intelligence" });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("textbox", { name: "What are you building?" })).toHaveValue(/researches companies/);
    await page.getByRole("button", { name: "Find my stack" }).click();
    await expect(page).toHaveURL(/example=company-intelligence/);
    await expect(page.getByRole("textbox", { name: "What should your agent do?" })).toHaveValue(/researches companies/);
  });

  test("every capability blueprint card opens the builder with its objective", async ({ page }) => {
    await page.goto("/");
    const cards = page.locator("#blueprints a[data-stretched]");
    const count = await cards.count();
    expect(count).toBe(5);
    for (let i = 0; i < count; i++) {
      await page.goto("/#blueprints");
      const title = (await cards.nth(i).textContent())!.trim();
      await cards.nth(i).click();
      await expect(page).toHaveURL(/\/builder\?example=/);
      await expect(
        page.getByRole("textbox", { name: "What should your agent do?" }),
        `card "${title}"`,
      ).not.toHaveValue("");
      await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
    }
  });

  test("CTAs point at real sections and pages", async ({ page }) => {
    await page.goto("/");
    for (const id of ["intent", "benchmarks", "blueprints"]) await expect(page.locator(`#${id}`)).toHaveCount(1);
    await page
      .getByRole("link", { name: /Explore benchmarks/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/benchmarks$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("benchmarks");
  });

  test("every internal link on the homepage resolves", async ({ page }) => {
    await page.goto("/");
    const hrefs = await page
      .locator('a[href^="/"]')
      .evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute("href")!.split("#")[0]))]);
    expect(hrefs.length).toBeGreaterThan(10);
    for (const href of hrefs) expect((await page.request.get(href)).status(), href).toBe(200);
  });

  test("registry figures match the attributed snapshot", async ({ page }) => {
    await page.goto("/");
    const hero = page.locator("section", { has: page.getByRole("heading", { level: 1 }) });
    await expect(hero).toContainText(fmt(snapshot.totals.active));
    await expect(hero).toContainText(fmt(snapshot.totals.namespaces));
    await expect(hero).toContainText("Official MCP Registry");
    const panel = page.locator("#problem");
    await expect(panel).toContainText(fmt(snapshot.totals.withRemote));
    await expect(panel).toContainText(fmt(snapshot.totals.packageOnly));
    await expect(panel.getByRole("link", { name: /Source: registry API/ })).toHaveAttribute("rel", /noopener/);
  });

  test("ecosystem strip shows real package-registry counts", async ({ page }) => {
    await page.goto("/");
    const strip = page.locator("section", { has: page.locator("#ecosystem-heading") });
    for (const count of Object.values(snapshot.packagesByRegistry)) {
      await expect(strip).toContainText(`${fmt(count)} servers`);
    }
  });

  test("the pilot study shows no measured results", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#benchmarks");
    await expect(section).toContainText("Study design only: no runs yet");
    // Every candidate stack is labelled as planned; nothing reads as a result.
    await expect(section.getByText("Planned", { exact: true })).toHaveCount(3);
    await expect(section).not.toContainText("%");
  });

  test("the benchmarks page shows which pilot endpoints still need verifying", async ({ page }) => {
    await page.goto("/benchmarks");
    const stacks = page.getByRole("list", { name: "Candidate stacks" });
    await expect(stacks.getByText("Endpoint to verify")).toHaveCount(2);
    await expect(stacks.getByText("Hosted endpoint listed")).toHaveCount(3);
  });

  test("latest research lists the real publications and links to them", async ({ page }) => {
    await page.goto("/");
    const reports = page.locator('#research a[href^="/research/"]');
    expect(await reports.count()).toBeGreaterThan(0);
    for (const href of await reports.evaluateAll((els) => els.map((a) => a.getAttribute("href")!))) {
      expect((await page.request.get(href)).status(), href).toBe(200);
    }
  });

  test("social metadata and image are served", async ({ page, request }) => {
    await page.goto("/");
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og).toBeTruthy();
    const res = await request.get(new URL(og!).pathname + new URL(og!).search);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  });
});

test.describe("homepage without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("example chips still reach the builder", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Deep research" }).click();
    await expect(page).toHaveURL(/example=deep-research/);
    // The builder streams its workspace, which needs JavaScript to reveal; the
    // homepage form itself must still deliver the example to the server.
    await expect(page.locator("#builder-intent")).toHaveValue(/cited report/);
  });
});

// These hold with or without a catalog database: the objective editor always renders.
test.describe("stack builder objective", () => {
  test("starts empty when no objective is given", async ({ page }) => {
    await page.goto("/builder");
    await expect(page.getByRole("textbox", { name: "What should your agent do?" })).toHaveValue("");
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  });

  test("renders the objective as text, never as markup", async ({ page }) => {
    let dialogs = 0;
    page.on("dialog", (d) => {
      dialogs++;
      void d.dismiss();
    });
    const payload = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    await page.goto(`/builder?intent=${encodeURIComponent(payload)}`);
    await expect(page.getByRole("textbox", { name: "What should your agent do?" })).toHaveValue(payload);
    expect(dialogs).toBe(0);
  });

  test("caps the objective length", async ({ page }) => {
    await page.goto(`/builder?intent=${"a".repeat(2000)}`);
    expect((await page.getByRole("textbox", { name: "What should your agent do?" }).inputValue()).length).toBe(500);
  });
});

test.describe("hero galaxy", () => {
  const transformOf = (page: import("@playwright/test").Page) =>
    page
      .locator("[data-galaxy-node]")
      .first()
      .evaluate((el) => (el as HTMLElement).style.transform);

  test("is decorative and keeps orbiting", async ({ page }) => {
    await page.goto("/");
    const galaxy = page.getByTestId("galaxy");
    await expect(galaxy).toHaveAttribute("aria-hidden", "true");
    await expect(galaxy).toHaveAttribute("data-ready", "true");
    const before = await transformOf(page);
    await page.waitForTimeout(800);
    expect(await transformOf(page)).not.toBe(before);
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("renders a still frame", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByTestId("galaxy")).toHaveAttribute("data-ready", "true");
      const before = await transformOf(page);
      await page.waitForTimeout(800);
      expect(await transformOf(page)).toBe(before);
    });
  });
});
