import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

/**
 * Release 01 public surfaces: research, publishers, forms, funnel events, SEO.
 * Form persistence is checked in the database when E2E_DATABASE_URL is set.
 */
const DB = process.env.E2E_DATABASE_URL;
const REPORT = "/research/state-of-the-mcp-registry-december-2026";

async function dbRows<T>(sql: string, params: unknown[]): Promise<T[]> {
  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  try {
    return (await client.query(sql, params)).rows as T[];
  } finally {
    await client.end();
  }
}

/** A distinct client address per test, so per-address rate limits don't couple tests. */
async function asClient(page: Page, tag: string) {
  const n = [...tag].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 250, 7) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${n}` });
}

const unique = (info: { project: { name: string }; title: string }) =>
  `e2e-${info.project.name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@example.com`;

test.describe("research center", () => {
  test("the tool discovery note shows its findings, tables and working downloads", async ({ page, request }) => {
    const NOTE = "/research/how-ai-agents-discover-and-select-tools";
    await page.goto("/research");
    await page.getByRole("link", { name: "How AI agents discover and select tools" }).first().click();
    await expect(page).toHaveURL(new RegExp(`${NOTE}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("How AI agents discover and select tools");
    await expect(page.getByTestId("finding")).toHaveCount(3);
    await expect(page.getByTestId("finding").first()).toContainText("2,193");
    for (const heading of ["Methodology", "Limitations", "References"]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await expect(page.getByText("Controlled experiment").first()).toBeVisible();
    const downloads = {
      ".pdf": "application/pdf",
      ".csv": "text/csv",
      ".json": "application/json",
    } as const;
    for (const [ext, type] of Object.entries(downloads)) {
      const href = await page.locator(`a[download][href$="${ext}"]`).first().getAttribute("href");
      const res = await request.get(href!);
      expect(res.status(), href!).toBe(200);
      expect(res.headers()["content-type"], href!).toContain(type);
    }
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld.headline).toBe("How AI agents discover and select tools");
    expect(ld.isBasedOn.description).toContain("offline BM25 retrieval study");
  });

  test("the tool selection note shows its findings, charts, tables and data", async ({ page, request }) => {
    const PAGE = "/research/how-an-ai-agent-chooses-between-look-alike-tools";
    await page.goto("/research");
    await page.getByRole("link", { name: "How an AI agent chooses between look-alike tools" }).first().click();
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "How an AI agent chooses between look-alike tools",
    );
    await expect(page.getByTestId("finding")).toHaveCount(5);
    await expect(page.getByTestId("finding").first()).toContainText("96% → 60%");
    for (const heading of [
      "Look-alike tools",
      "Which tools to show",
      "Definitions and wording",
      "Measured tokens and cost",
      "Method and limits",
    ]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    const lists = page.getByRole("table", { name: /Tool lists compared/ });
    await expect(lists.getByRole("row", { name: /All 220 tools/ })).toContainText("$0.0069");
    const tests = page.getByRole("table", { name: /Every paired comparison/ });
    await expect(tests.getByRole("row")).toHaveCount(14);
    for (const [ext, type] of [
      [".csv", "text/csv"],
      [".json", "application/json"],
    ] as const) {
      const href = await page.locator(`a[download][href$="${ext}"]`).first().getAttribute("href");
      const res = await request.get(href!);
      expect(res.status(), href!).toBe(200);
      expect(res.headers()["content-type"], href!).toContain(type);
    }
    await expect(page.getByRole("link", { name: "public GitHub Actions run" })).toHaveAttribute(
      "href",
      /^https:\/\/github\.com\/.+\/actions\/runs\/\d+$/,
    );
    await expect(page.getByRole("link", { name: "Code", exact: true })).toHaveAttribute(
      "href",
      /github\.com\/.+\/research\/agent-capability-lab$/,
    );
  });

  test("the tool exposure cost note shows its findings, tables and data", async ({ page, request }) => {
    const PAGE = "/research/what-it-costs-to-show-an-agent-its-tools";
    await page.goto("/research");
    await page.getByRole("link", { name: "What it costs to show an AI agent its tools" }).first().click();
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What it costs to show an AI agent its tools");
    await expect(page.getByTestId("finding")).toHaveCount(5);
    await expect(page.getByTestId("finding").first()).toContainText("15.9×");
    await expect(page.getByTestId("finding").nth(2)).toContainText("28.7%");
    for (const heading of [
      "What showing tools costs",
      "Where tools overlap",
      "What we measure next",
      "Method and limits",
    ]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    const costs = page.getByRole("table", { name: /cost of tool definitions per 1,000 tasks/ });
    await expect(costs.getByRole("row", { name: /All 220 benchmark tools/ })).toContainText("$1,337");
    for (const [ext, type] of [
      [".csv", "text/csv"],
      [".json", "application/json"],
    ] as const) {
      const href = await page.locator(`a[download][href$="${ext}"]`).first().getAttribute("href");
      const res = await request.get(href!);
      expect(res.status(), href!).toBe(200);
      expect(res.headers()["content-type"], href!).toContain(type);
    }
    await expect(page.getByRole("link", { name: "Code", exact: true })).toHaveAttribute(
      "href",
      /github\.com\/.+\/research\/agent-capability-lab$/,
    );
  });

  test("the capability intelligence report shows its findings, data, dashboard and code", async ({ page, request }) => {
    const PAGE = "/research/agent-capability-intelligence-supply-demand-discovery";
    await page.goto("/research");
    await page.getByRole("link", { name: "What AI agents need, what exists, and how they find it" }).first().click();
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "What AI agents need, what exists, and how they find it",
    );
    await expect(page.getByTestId("finding")).toHaveCount(6);
    await expect(page.getByTestId("finding").nth(2)).toContainText("28.7%");
    for (const heading of ["Data we used", "Limitations", "Data and reproduction", "Sources and attribution"]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Model selection: measured separately" })).toBeVisible();
    for (const [ext, type] of [
      [".csv", "text/csv"],
      [".json", "application/json"],
    ] as const) {
      const href = await page.locator(`a[download][href$="${ext}"]`).first().getAttribute("href");
      const res = await request.get(href!);
      expect(res.status(), href!).toBe(200);
      expect(res.headers()["content-type"], href!).toContain(type);
    }
    const dashboard = await page.getByRole("link", { name: "Dashboard", exact: true }).getAttribute("href");
    const res = await request.get(dashboard!);
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("Agent Capability Intelligence");
    await expect(page.getByRole("link", { name: "Code", exact: true })).toHaveAttribute(
      "href",
      /^https:\/\/github\.com\/.+\/research\/agent-capability-lab$/,
    );
  });

  test("lists the published report and links to it", async ({ page }) => {
    await page.goto("/research");
    await page
      .getByRole("link", { name: /The state of the Official MCP Registry/ })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`${REPORT}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("The state of the Official MCP Registry");
  });

  test("report shows findings, methodology, limitations and working downloads", async ({ page, request }) => {
    await page.goto(REPORT);
    await expect(page.getByTestId("finding")).toHaveCount(5);
    for (const heading of ["Methodology", "Limitations"]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    // Check content, not just status: an unknown path under /research streams a
    // not-found page that can still answer 200.
    const json = await page.locator('a[href$=".json"]').first().getAttribute("href");
    const jsonRes = await request.get(json!);
    expect(jsonRes.status(), json!).toBe(200);
    expect(jsonRes.headers()["content-type"]).toContain("application/json");
    expect((await jsonRes.json()).totals.active).toBeGreaterThan(0);
    const csv = await page.locator('a[href$=".csv"]').first().getAttribute("href");
    const csvRes = await request.get(csv!);
    expect(csvRes.status(), csv!).toBe(200);
    expect(csvRes.headers()["content-type"]).toContain("text/csv");
    expect((await csvRes.text()).split("\n")[0]).toBe("section,key,label,metric,value");
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld["@type"]).toBe("Report");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${REPORT}$`));
  });

  test("share links point at the public report URL", async ({ page }) => {
    await page.goto(REPORT);
    const share = page.getByTestId("share-links");
    const linkedin = await share.getByRole("link", { name: /LinkedIn/ }).getAttribute("href");
    expect(linkedin).toMatch(/^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\/\?url=/);
    expect(decodeURIComponent(linkedin!)).toContain(REPORT);
    await expect(share.getByRole("link", { name: /^X/ })).toHaveAttribute("href", /^https:\/\/x\.com\/intent\/post\?/);
  });

  test("the report's social image is served", async ({ page, request }) => {
    await page.goto(REPORT);
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    const res = await request.get(new URL(og!).pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  });

  test("an unknown report is not found", async ({ page }) => {
    await page.goto("/research/not-a-report");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page does not exist.");
  });
});

test.describe("benchmarks and methodology", () => {
  test("benchmarks show no results until a study has run", async ({ page }) => {
    await page.goto("/benchmarks");
    await expect(page.getByText("No benchmark results have been published yet.")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/\d+(\.\d+)?%/);
  });

  test("methodology covers data classes and evidence levels", async ({ page }) => {
    await page.goto("/methodology");
    for (const id of ["data-classes", "evidence", "recommendations", "independence"]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
  });
});

test.describe("forms", () => {
  test("early access signup is stored and confirmed", async ({ page }, info) => {
    test.skip(!DB, "needs E2E_DATABASE_URL");
    await asClient(page, info.title + info.project.name);
    const email = unique(info);
    await page.goto("/early-access");
    const form = page.getByTestId("signup-form-full");
    await form.getByLabel("Work email").fill(email);
    await form.getByRole("button", { name: "Join the early-access list" }).click();
    await expect(page.getByTestId("form-success")).toBeVisible();
    const rows = await dbRows<{ interests: string[]; source_path: string }>(
      "select interests, source_path from signups where email = $1",
      [email],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.interests.length).toBeGreaterThan(0);
    expect(rows[0]!.source_path).toBe("/early-access");
  });

  test("a second signup merges interests instead of duplicating", async ({ page }, info) => {
    test.skip(!DB, "needs E2E_DATABASE_URL");
    await asClient(page, info.title + info.project.name);
    const email = unique(info);
    await page.goto("/research");
    const compact = page.getByTestId("signup-form-compact");
    await compact.getByLabel("Email").fill(email);
    await compact.getByRole("button").click();
    await expect(page.getByTestId("form-success")).toBeVisible();
    await page.goto("/benchmarks");
    await page.getByTestId("signup-form-compact").getByLabel("Email").fill(email.toUpperCase());
    await page.getByTestId("signup-form-compact").getByRole("button").click();
    await expect(page.getByTestId("form-success")).toBeVisible();
    const rows = await dbRows<{ interests: string[] }>("select interests from signups where email = $1", [email]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.interests).toEqual(["benchmarks", "research_updates"]);
  });

  test("invalid input shows field errors and keeps what was typed", async ({ page }, info) => {
    await asClient(page, info.title + info.project.name);
    await page.goto("/early-access");
    const form = page.getByTestId("signup-form-full");
    await form.getByLabel("Work email").fill("not-an-email");
    await form.getByLabel(/What are you building/).fill("a research agent");
    // Bypass the browser's own email check to exercise server validation.
    await form.evaluate((f) => f.setAttribute("novalidate", ""));
    await form.getByRole("button", { name: "Join the early-access list" }).click();
    await expect(page.getByTestId("form-error")).toBeVisible();
    await expect(form.getByLabel("Work email")).toHaveValue("not-an-email");
    await expect(form.getByLabel(/What are you building/)).toHaveValue("a research agent");
  });

  test("a filled honeypot looks successful but stores nothing", async ({ page }, info) => {
    test.skip(!DB, "needs E2E_DATABASE_URL");
    await asClient(page, info.title + info.project.name);
    const email = unique(info);
    await page.goto("/early-access");
    const form = page.getByTestId("signup-form-full");
    await form.getByLabel("Work email").fill(email);
    await form.locator('input[name="website"]').evaluate((el: HTMLInputElement) => (el.value = "http://spam.example"));
    await form.getByRole("button", { name: "Join the early-access list" }).click();
    await expect(page.getByTestId("form-success")).toBeVisible();
    expect(await dbRows("select 1 from signups where email = $1", [email])).toHaveLength(0);
  });

  test("publisher inquiry is stored with its capabilities", async ({ page }, info) => {
    test.skip(!DB, "needs E2E_DATABASE_URL");
    await asClient(page, info.title + info.project.name);
    const email = unique(info);
    await page.goto("/publishers/submit");
    const form = page.getByTestId("publisher-form");
    await form.getByLabel("Company or project").fill("Example Co");
    await form.getByLabel("Contact email").fill(email);
    await form.getByLabel("MCP server or documentation URL").fill("https://example.com/mcp");
    await form.getByRole("checkbox", { name: "Web search" }).check();
    await form.getByLabel("What would you like to explore?").selectOption("independent_evaluation");
    await form.getByRole("button", { name: /send/i }).click();
    await expect(page.getByTestId("form-success")).toContainText("can't evaluate every server");
    const rows = await dbRows<{ capabilities: string[]; status: string; server_url: string }>(
      "select capabilities, status, server_url from publisher_inquiries where email = $1",
      [email],
    );
    expect(rows).toEqual([{ capabilities: ["web-search"], status: "new", server_url: "https://example.com/mcp" }]);
  });

  test("publisher inquiry rejects a non-https URL", async ({ page }, info) => {
    await asClient(page, info.title + info.project.name);
    await page.goto("/publishers/submit");
    const form = page.getByTestId("publisher-form");
    await form.evaluate((f) => f.setAttribute("novalidate", ""));
    await form.getByLabel("Company or project").fill("Example Co");
    await form.getByLabel("Contact email").fill("dev@example.com");
    await form.getByLabel("MCP server or documentation URL").fill("http://example.com");
    await form.getByRole("checkbox", { name: "Web search" }).check();
    await form.getByLabel("What would you like to explore?").selectOption("independent_evaluation");
    await form.getByRole("button", { name: /send/i }).click();
    await expect(page.getByTestId("form-error")).toBeVisible();
    await expect(form.getByLabel("MCP server or documentation URL")).toHaveValue("http://example.com");
  });
});

test.describe("funnel events", () => {
  test("viewing a report records one event with no query string", async ({ page }, info) => {
    test.skip(!DB, "needs E2E_DATABASE_URL");
    await asClient(page, info.title + info.project.name);
    const since = new Date();
    const posted = page.waitForRequest((r) => r.url().endsWith("/api/events") && r.method() === "POST");
    await page.goto(`${REPORT}?utm_source=e2e-${info.project.name}&secret=1`);
    await posted;
    await expect
      .poll(async () =>
        dbRows<{ path: string; utm_source: string; props: Record<string, unknown> }>(
          "select path, utm_source, props from growth_events where name = 'research_viewed' and occurred_at >= $1 and utm_source = $2",
          [since, `e2e-${info.project.name}`],
        ),
      )
      .toHaveLength(1);
    const [row] = await dbRows<{ path: string }>(
      "select path from growth_events where occurred_at >= $1 and utm_source = $2",
      [since, `e2e-${info.project.name}`],
    );
    expect(row!.path).toBe(REPORT);
  });

  test("the events endpoint validates input and origin", async ({ request, baseURL }) => {
    const ok = { name: "research_viewed", path: "/research" };
    const origin = { origin: baseURL! };
    expect(
      (await request.post("/api/events", { data: { ...ok, props: { intent: "x" } }, headers: origin })).status(),
    ).toBe(400);
    expect((await request.post("/api/events", { data: { name: "nope", path: "/" }, headers: origin })).status()).toBe(
      400,
    );
    expect(
      (await request.post("/api/events", { data: ok, headers: { origin: "https://evil.example" } })).status(),
    ).toBe(403);
    expect((await request.post("/api/events", { data: ok, headers: { ...origin, dnt: "1" } })).status()).toBe(204);
    expect(
      (
        await request.post("/api/events", {
          data: "x".repeat(4000),
          headers: { ...origin, "content-type": "application/json" },
        })
      ).status(),
    ).toBe(413);
  });
});

test.describe("publishers", () => {
  test("landing page leads to the inquiry form", async ({ page }) => {
    await page.goto("/publishers");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Understand how AI agents discover, select, and use your tools.",
    );
    await page
      .getByRole("link", { name: /Start a conversation/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/publishers\/submit$/);
  });
});

test.describe("SEO", () => {
  test("robots.txt blocks crawling before launch", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    expect(await res.text()).toMatch(/Disallow: \/\s*$/m);
  });

  test("sitemap lists the public pages", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const p of ["/research", REPORT, "/methodology", "/benchmarks", "/publishers", "/early-access"]) {
      expect(xml).toContain(`${p}</loc>`);
    }
    expect(xml).not.toContain("/builder");
  });

  test("pages are noindex until launch", async ({ page }) => {
    await page.goto("/research");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

const PUBLIC_PAGES = [
  "/research",
  REPORT,
  "/benchmarks",
  "/methodology",
  "/publishers",
  "/publishers/submit",
  "/early-access",
  "/docs",
  "/privacy",
];

test("new public pages render without errors or horizontal overflow", async ({ page }) => {
  for (const path of PUBLIC_PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("the privacy notice and footer name the operator", async ({ page }) => {
  await page.goto("/privacy");
  const who = page.getByRole("region", { name: "Who runs this site" });
  await expect(who).toContainText("Optivio is operated by Jaguar AI");
  await expect(who.getByRole("link", { name: "Jaguar AI" })).toHaveAttribute("href", "https://www.jaguarai.ai");
  await expect(page.getByRole("contentinfo")).toContainText("Optivio is operated by Jaguar AI");
});
