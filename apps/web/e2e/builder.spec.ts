import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Stack Builder journeys against the synthetic fixture
 * (data/fixtures/catalog-fixture.json). Requires E2E_DATABASE_URL.
 *
 * Each test uses its own client address, so rate limits (keyed by the
 * forwarded address, as on Vercel) never couple tests together.
 */
test.skip(!process.env.E2E_DATABASE_URL, "Set E2E_DATABASE_URL to a local Postgres to run builder tests");

let ipCounter = 0;
const clientIp = (info: { workerIndex: number; parallelIndex: number }) =>
  `10.${info.workerIndex % 250}.${info.parallelIndex % 250}.${(ipCounter++ % 250) + 1}`;
test.beforeEach(async ({ context }, info) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": clientIp(info) });
});

const OBJECTIVE = "An agent that searches the web and stores results in a database.";
const builderUrl = (extra = "") => `/builder?intent=${encodeURIComponent(OBJECTIVE)}${extra}`;
const pick = (page: Page, server: string) => page.locator(`[data-testid="stack-pick"][data-server="${server}"]`);

test.describe("stack builder", () => {
  test("turns an objective into a covered stack of real catalog servers", async ({ page }) => {
    await page.goto(builderUrl());
    const requirements = page.getByTestId("requirement-list");
    await expect(requirements).toContainText("Web search");
    await expect(requirements).toContainText("Database");
    await expect(page.getByTestId("decomposition-method")).toContainText("keyword rules (no AI model)");
    await expect(page.getByTestId("coverage-count")).toHaveText("2/2 covered · 2 servers");
    await expect(pick(page, "com.example/search")).toBeVisible();
    await expect(pick(page, "com.example/notes-db")).toBeVisible();
    // Evidence is honest: candidate level, nothing benchmark-tested.
    await expect(pick(page, "com.example/search")).toContainText("Evidence: Candidate");
    await expect(pick(page, "com.example/search")).toContainText("Not tested yet");
    await expect(page.getByTestId("evidence-panel")).toContainText("Benchmark-tested: none yet");
    // Never a numeric confidence score.
    await expect(page.getByTestId("stack-panel")).not.toContainText("%");
  });

  test("removing a server shows the gap, and restoring it closes the gap", async ({ page }) => {
    await page.goto(builderUrl());
    await page.getByRole("link", { name: "Remove from stack (Example Notes Database)" }).click();
    await expect(page).toHaveURL(/skip=com\.example%2Fnotes-db/);
    await expect(page.getByTestId("coverage-count")).toHaveText("1/2 covered · 1 server");
    await expect(page.getByTestId("uncovered")).toBeVisible();
    await expect(page.getByTestId("removed-servers")).toContainText("com.example/notes-db");
    await page.getByRole("link", { name: "Restore com.example/notes-db" }).click();
    await expect(page.getByTestId("coverage-count")).toHaveText("2/2 covered · 2 servers");
  });

  test("only tools for requested capabilities start selected; choices are kept in the URL", async ({ page }) => {
    await page.goto(builderUrl());
    const tools = pick(page, "com.example/search").getByRole("list", { name: "Tools on Example Search" });
    // fetch_page does extraction, which wasn't requested: least privilege by default.
    await expect(tools).toContainText("web_searchselected");
    await expect(tools).toContainText("fetch_pagenot selected");
    // The last selected tool can't be deselected.
    await expect(tools.getByRole("link", { name: "Deselect web_search" })).toHaveCount(0);
    await tools.getByRole("link", { name: "Select fetch_page" }).click();
    await expect(page).toHaveURL(/tools=com\.example%2Fsearch(~|%7E)/);
    await expect(tools).toContainText("fetch_pageselected");
    await page.reload();
    await expect(tools).toContainText("fetch_pageselected");
    await tools.getByRole("link", { name: "Deselect fetch_page" }).click();
    await expect(tools).toContainText("fetch_pagenot selected");
  });

  test("capabilities can be removed and added back", async ({ page }) => {
    await page.goto(builderUrl());
    await page.getByRole("link", { name: "Remove Database" }).click();
    await expect(page.getByTestId("requirement-list")).not.toContainText("Database");
    await expect(page.getByTestId("coverage-count")).toHaveText("1/1 covered · 1 server");
    await page.getByLabel("Add a capability").selectOption("database");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByTestId("coverage-count")).toHaveText("2/2 covered · 2 servers");
  });

  test("cost and speed priorities say they can't change the order yet", async ({ page }) => {
    await page.goto(builderUrl());
    await page.getByRole("link", { name: /^Cost/ }).click();
    await expect(page.getByRole("link", { name: /^Cost/ })).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("priority-unmeasured")).toBeVisible();
  });

  test("a server you add that can't be used is reported with the reason, never silently dropped", async ({ page }) => {
    await page.goto(`${builderUrl()}&use=${encodeURIComponent("io.github.example-user/local-files")}`);
    await expect(page.getByTestId("pinned-excluded")).toContainText("Example Local Files");
    await expect(page.getByTestId("pinned-excluded")).toContainText(/hosted endpoint/i);
    await expect(page.getByTestId("excluded")).toContainText("added by you");
    await expect(pick(page, "io.github.example-user/local-files")).toHaveCount(0);
  });

  test("a pinned server from a tool page stays, even when it covers nothing requested", async ({ page }) => {
    await page.goto(`${builderUrl()}&add=${encodeURIComponent("org.example/research-papers/x")}`);
    await expect(pick(page, "org.example/research-papers")).toContainText("covers none of the requested capabilities");
  });

  test("save → share page → manifest → edit as a new revision", async ({ page }) => {
    await page.goto(builderUrl());
    await page.getByRole("button", { name: "Save stack" }).click();
    await expect(page).toHaveURL(/\/stacks\/stk_[a-z0-9]+\?saved=1$/);
    await expect(page.getByTestId("saved-notice")).toBeVisible();
    await expect(page.getByTestId("stack-meta")).toContainText("revision 1");
    await expect(page.getByTestId("saved-servers")).toContainText("Example Search");
    await expect(page.getByTestId("saved-servers")).toContainText("Example Notes Database");
    await expect(page.getByTestId("connect-status")).toBeVisible();

    const id = new URL(page.url()).pathname.split("/").pop()!;
    const manifest = await (await page.request.get(`/api/stacks/${id}/manifest`)).json();
    expect(manifest.id).toBe(id);
    expect(manifest.revision).toBe(1);
    expect(manifest.servers.map((s: { serverId: string }) => s.serverId).sort()).toEqual([
      "com.example/notes-db",
      "com.example/search",
    ]);
    expect(manifest.permissions.allowWriteTools).toBe(false);
    expect(JSON.stringify(manifest)).not.toMatch(/token|secret/i);

    await page.getByRole("link", { name: "Edit in the builder" }).click();
    await expect(page).toHaveURL(new RegExp(`stack=${id}`));
    await page.getByRole("link", { name: "Remove Database" }).click();
    await expect(page.getByTestId("coverage-count")).toHaveText("1/1 covered · 1 server");
    await page.getByRole("button", { name: "Save new revision" }).click();
    await expect(page).toHaveURL(new RegExp(`/stacks/${id}\\?saved=2$`));
    await expect(page.getByTestId("stack-meta")).toContainText("revision 2");
    await expect(page.getByTestId("saved-servers")).not.toContainText("Example Notes Database");

    await page.goto("/stacks");
    await expect(page.getByTestId("saved-stacks").locator(`a[href="/stacks/${id}"]`)).toContainText("revision 2");
  });

  test("another browser can view and copy a saved stack, but not edit it", async ({ page, browser }) => {
    await page.goto(builderUrl());
    await page.getByRole("button", { name: "Save stack" }).click();
    await expect(page).toHaveURL(/\/stacks\/stk_/);
    const url = page.url().split("?")[0];
    const other = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "10.251.0.1" } });
    const otherPage = await other.newPage();
    await otherPage.goto(url);
    await expect(otherPage.getByRole("link", { name: "Edit in the builder" })).toHaveCount(0);
    await otherPage.getByRole("link", { name: "Open a copy in the builder" }).click();
    await expect(otherPage).not.toHaveURL(/stack=/);
    await expect(otherPage.getByRole("button", { name: "Save stack" })).toBeVisible();
    await other.close();
  });

  test("starter stacks are computed from the catalog", async ({ page }) => {
    await page.goto("/stacks");
    await expect(page.getByTestId("starter-stack")).toHaveCount(5);
    await page
      .getByTestId("starter-stack")
      .first()
      .getByRole("link", { name: /Customize in the builder/ })
      .click();
    await expect(page).toHaveURL(/\/builder\?/);
  });

  test("unknown stacks show not-found, with noindex", async ({ page }) => {
    for (const path of ["/stacks/stk_doesnotexist1", "/stacks/not-an-id"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(/does not exist/i);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    }
  });
});

test.describe("builder API", () => {
  test("POST /api/recommendations returns grounded picks", async ({ request }, info) => {
    const headers = { "x-forwarded-for": clientIp(info) };
    const res = await request.post("/api/recommendations", { data: { objective: OBJECTIVE }, headers });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.dataClass).toBe("registry_metadata");
    expect(body.stack.map((p: { server: { name: string } }) => p.server.name).sort()).toEqual([
      "com.example/notes-db",
      "com.example/search",
    ]);
    expect(JSON.stringify(body)).not.toMatch(/"score"|confidence/i);
  });

  test("rejects bad input without echoing it", async ({ request }, info) => {
    const headers = { "x-forwarded-for": clientIp(info) };
    const wrongType = await request.post("/api/recommendations", {
      data: "objective=x",
      headers: { ...headers, "content-type": "text/plain" },
    });
    expect(wrongType.status()).toBe(415);
    const unknownField = await request.post("/api/recommendations", {
      data: { objective: "x", evil: "<script>" },
      headers,
    });
    expect(unknownField.status()).toBe(400);
    expect(await unknownField.text()).not.toContain("<script>");
    const tooLong = await request.post("/api/recommendations", { data: { objective: "a".repeat(20_000) }, headers });
    expect([400, 413]).toContain(tooLong.status());
  });

  test("GET /api/capabilities lists the taxonomy", async ({ request }) => {
    const res = await request.get("/api/capabilities");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.capabilities.map((c: { slug: string }) => c.slug)).toContain("web-search");
  });

  test("stacks: create, read, and edit only with the edit token", async ({ request }, info) => {
    const headers = { "x-forwarded-for": clientIp(info) };
    const created = await request.post("/api/stacks", { data: { objective: OBJECTIVE }, headers });
    expect(created.status()).toBe(201);
    const { id, editToken, revision } = await created.json();
    expect(id).toMatch(/^stk_/);
    expect(revision).toBe(1);

    const read = await request.get(`/api/stacks/${id}`);
    expect(read.status()).toBe(200);
    expect(JSON.stringify(await read.json())).not.toContain(editToken);

    const patch = { objective: OBJECTIVE, skip: ["com.example/notes-db"] };
    expect((await request.patch(`/api/stacks/${id}`, { data: patch, headers })).status()).toBe(401);
    const wrong = await request.patch(`/api/stacks/${id}`, {
      data: patch,
      headers: { ...headers, authorization: "Bearer not-the-token" },
    });
    expect(wrong.status()).toBe(403);
    const ok = await request.patch(`/api/stacks/${id}`, {
      data: patch,
      headers: { ...headers, authorization: `Bearer ${editToken}` },
    });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).revision).toBe(2);

    expect((await request.get("/api/stacks/stk_doesnotexist1")).status()).toBe(404);
    expect((await request.get("/api/stacks/not-an-id")).status()).toBe(404);
  });

  test("recommendations are rate limited per client", async ({ request }, info) => {
    test.skip(info.project.name !== "desktop", "one project is enough");
    const headers = { "x-forwarded-for": "10.252.0.1" };
    // 30 per minute in fixed windows: 61 requests must cross the limit in some window.
    let limited = null as null | { status: number; retryAfter: string | null };
    for (let i = 0; i < 61 && !limited; i++) {
      const res = await request.post("/api/recommendations", { data: { objective: "search the web" }, headers });
      if (res.status() === 429) limited = { status: 429, retryAfter: res.headers()["retry-after"] ?? null };
      else expect(res.status()).toBe(200);
    }
    expect(limited?.status).toBe(429);
    expect(Number(limited?.retryAfter)).toBeGreaterThan(0);
  });
});

test.describe("builder accessibility", () => {
  for (const theme of ["dark", "light"] as const) {
    for (const path of [builderUrl(), "/stacks"]) {
      test(`no WCAG A/AA violations on ${path.split("?")[0]} (${theme})`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("si-theme", t), theme);
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} — ${v.help}`)).toEqual([]);
      });
    }
  }

  test("saved stack page has no WCAG A/AA violations", async ({ page }) => {
    await page.goto(builderUrl());
    await page.getByRole("button", { name: "Save stack" }).click();
    await expect(page).toHaveURL(/\/stacks\/stk_/);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} — ${v.help}`)).toEqual([]);
  });

  test("no horizontal overflow on the builder", async ({ page }) => {
    await page.goto(builderUrl());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
