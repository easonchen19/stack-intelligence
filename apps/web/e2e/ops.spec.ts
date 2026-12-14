import { expect, test } from "@playwright/test";
import pg from "pg";
import { E2E_CRON_SECRET } from "./constants";

/** Operations: security headers, CSP compatibility, health and the maintenance job. */
const DB = process.env.E2E_DATABASE_URL;

async function sql<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

test("responses carry the security headers", async ({ request }) => {
  for (const path of ["/", "/research", "/api/health"]) {
    const res = await request.get(path);
    const h = res.headers();
    expect(h["content-security-policy"], path).toContain("default-src 'self'");
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"], path).toBeUndefined();
  }
});

test("pages work under the CSP without violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to (load|execute|connect|apply)/i.test(m.text())) violations.push(m.text());
  });
  for (const path of [
    "/",
    "/builder?example=company-intelligence",
    "/research/state-of-the-mcp-registry-december-2026",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  // Theme toggle relies on the inline bootstrap script and client JS.
  await page.goto("/");
  const before = await page.locator("html").getAttribute("data-theme");
  await page.getByRole("button", { name: /theme/i }).first().click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", before ?? "");
  expect(violations).toEqual([]);
});

test("health reports readiness without configuration detail", async ({ request }) => {
  const res = await request.get("/api/health");
  const body = await res.json();
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(Object.keys(body).sort()).toEqual(["catalogSyncedAt", "commit", "database", "status"]);
  if (DB) {
    expect(res.status()).toBe(200);
    expect(body).toMatchObject({ status: "ok", database: "ok" });
  } else {
    expect(body).toMatchObject({ status: "degraded", database: "not_configured" });
  }
});

test.describe("maintenance job", () => {
  test("refuses requests without the cron secret", async ({ request }) => {
    expect((await request.get("/api/cron/maintenance")).status()).toBe(401);
    const wrong = await request.get("/api/cron/maintenance", { headers: { authorization: "Bearer nope" } });
    expect(wrong.status()).toBe(401);
  });

  test("prunes expired usage data and keeps recent rows", async ({ request }, info) => {
    test.skip(!DB, "needs E2E_DATABASE_URL");
    test.skip(info.project.name !== "desktop", "touches shared tables; run once");
    const tag = `anon_e2emaint${Date.now().toString(36)}`;
    await sql(
      `insert into growth_events (name, anonymous_id, path, props, occurred_at) values
       ('research_viewed', $1, '/research', '{}'::jsonb, now() - interval '400 days'),
       ('research_viewed', $1, '/research', '{}'::jsonb, now() - interval '2 days')`,
      [tag],
    );
    await sql(
      `insert into rate_limits (bucket, key_hash, window_start, count) values ($1, $2, now() - interval '3 days', 1)`,
      ["e2e-maint", tag],
    );
    const inquiryCompany = `E2E maint ${tag}`;
    await sql(
      `insert into publisher_inquiries (company, email, server_url, capabilities, objective, consent_version, created_at) values
       ($1, 'old@example.org', 'https://example.org/mcp', '{web-search}', 'other', 'test', now() - interval '25 months'),
       ($1, 'new@example.org', 'https://example.org/mcp', '{web-search}', 'other', 'test', now() - interval '1 month')`,
      [inquiryCompany],
    );

    const res = await request.get("/api/cron/maintenance", { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.retention.growthEvents).toBeGreaterThanOrEqual(1);
    expect(body.retention.rateLimits).toBeGreaterThanOrEqual(1);
    expect(body.retention.publisherInquiries).toBeGreaterThanOrEqual(1);
    // The fixture catalog has no complete registry sync, so the job must not
    // reach out to the registry here.
    expect(body.catalog).toEqual({ status: "skipped", reason: "no complete registry sync yet" });

    const left = await sql<{ old: number; recent: number }>(
      `select count(*) filter (where occurred_at < now() - interval '395 days')::int as old,
              count(*) filter (where occurred_at > now() - interval '3 days')::int as recent
       from growth_events where anonymous_id = $1`,
      [tag],
    );
    expect(left[0]).toEqual({ old: 0, recent: 1 });
    const limits = await sql<{ n: number }>("select count(*)::int as n from rate_limits where key_hash = $1", [tag]);
    expect(limits[0].n).toBe(0);
    const inquiries = await sql<{ email: string }>("select email from publisher_inquiries where company = $1", [
      inquiryCompany,
    ]);
    expect(inquiries.map((r) => r.email)).toEqual(["new@example.org"]);
    await sql("delete from publisher_inquiries where company = $1", [inquiryCompany]);
  });
});

test("no horizontal overflow at common phone widths", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "sets its own viewport sizes");
  for (const width of [375, 390, 414, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/research", "/publishers", "/benchmarks"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("streamed pages don't shift the layout as content arrives", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  for (const path of ["/explore", "/capabilities/web-search", "/stacks", "/builder?example=company-intelligence"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls, path).toBeLessThan(0.1);
  }
});
