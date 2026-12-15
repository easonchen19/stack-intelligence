import { gunzipSync } from "node:zlib";
import { expect, test, type Page, type Request } from "@playwright/test";

/**
 * Mixpanel product analytics: consent, the tracking plan and what is sent.
 * Runs only when the app was built with NEXT_PUBLIC_MIXPANEL_TOKEN (CI uses a
 * dummy token). Mixpanel's API is intercepted, so nothing leaves the machine.
 */
test.skip(!process.env.NEXT_PUBLIC_MIXPANEL_TOKEN, "built without NEXT_PUBLIC_MIXPANEL_TOKEN");
// These tests start as a visitor who hasn't chosen yet (the config presets "declined").
test.use({ storageState: { cookies: [], origins: [] } });

const DB = process.env.E2E_DATABASE_URL;
const MIXPANEL_API = "https://api-js.mixpanel.com/**";

type Sent = {
  url: string;
  path: string;
  body: string;
  events: { event: string; properties: Record<string, unknown> }[];
};

/** Captures every Mixpanel request, with track payloads decoded and replay bodies unzipped. */
async function captureMixpanel(page: Page): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(MIXPANEL_API, async (route) => {
    sent.push(decode(route.request()));
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"status":1,"error":null}' });
  });
  return sent;
}

function decode(request: Request): Sent {
  const url = request.url();
  const path = new URL(url).pathname;
  const raw = request.postDataBuffer() ?? Buffer.alloc(0);
  let body = raw.toString("utf8");
  let events: Sent["events"] = [];
  if (path.startsWith("/record")) {
    try {
      body = gunzipSync(raw).toString("utf8");
    } catch {
      // Not compressed (no CompressionStream): keep the raw text.
    }
  } else {
    const data = new URLSearchParams(body).get("data");
    if (data) {
      // JSON by default; base64-encoded JSON when api_payload_format is "base64".
      body =
        data.trimStart().startsWith("[") || data.trimStart().startsWith("{")
          ? data
          : Buffer.from(data, "base64").toString("utf8");
      try {
        const parsed = JSON.parse(body);
        events = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        events = [];
      }
    }
  }
  return { url, path, body, events };
}

const tracked = (sent: Sent[]) => sent.flatMap((s) => s.events);
const named = (sent: Sent[], name: string) => tracked(sent).filter((e) => e.event === name);

test("asks first: nothing loads or is sent before a choice, and declining sends nothing", async ({ page }) => {
  const sent = await captureMixpanel(page);
  await page.goto("/");
  const banner = page.getByTestId("consent-banner");
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("link", { name: "Details" })).toHaveAttribute("href", "/privacy#product-analytics");
  await page.waitForTimeout(1500);
  expect(sent).toEqual([]);

  await banner.getByRole("button", { name: "Decline" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await page.goto("/research");
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("consent-banner")).toBeHidden();
  expect(sent).toEqual([]);
  const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("mp_")));
  expect(stored).toEqual([]);
});

test("allowing sends landing_viewed with a clean address and records the homepage", async ({ page }) => {
  test.setTimeout(60_000);
  const sent = await captureMixpanel(page);
  await page.goto("/?utm_source=LinkedIn&utm_campaign=launch-week&ref=abc");
  await page.getByTestId("consent-banner").getByRole("button", { name: "Allow" }).click();
  await expect(page.getByTestId("consent-banner")).toBeHidden();

  await expect.poll(() => named(sent, "landing_viewed").length, { timeout: 20_000 }).toBe(1);
  const props = named(sent, "landing_viewed")[0].properties;
  expect(props).toMatchObject({ source: "linkedin", campaign: "launch-week", visitor_type: "new" });
  expect(props.timestamp_utc).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
  expect(String(props.$current_url)).not.toContain("ref=");
  expect(props).not.toHaveProperty("$referrer");
  expect(props).not.toHaveProperty("company_size_band");

  // A query key other than utm_* means no replay; the plain homepage records.
  await page.goto("/");
  await expect
    .poll(() => sent.filter((s) => s.path.startsWith("/record")).length, { timeout: 30_000 })
    .toBeGreaterThan(0);
  await expect
    .poll(() => named(sent, "landing_viewed").at(-1)?.properties.visitor_type, { timeout: 20_000 })
    .toBe("returning");
});

test("builder events carry counts and enums, never the objective, and the builder is never recorded", async ({
  page,
}) => {
  test.skip(!DB, "needs the catalog (E2E_DATABASE_URL)");
  test.setTimeout(60_000);
  const sent = await captureMixpanel(page);
  await page.goto("/");
  await page.getByTestId("consent-banner").getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => named(sent, "landing_viewed").length, { timeout: 20_000 }).toBe(1);

  const secret = "zebra42 quokka research of acme pricing";
  await page.getByRole("textbox", { name: "What are you building?" }).fill(secret);
  await page.getByRole("button", { name: "Find my stack" }).click();
  await expect(page).toHaveURL(/\/builder\?/);

  for (const name of ["agent_job_started", "agent_job_defined", "capability_matching_ran"]) {
    await expect.poll(() => named(sent, name).length, { timeout: 20_000 }).toBe(1);
  }
  expect(named(sent, "agent_job_started")[0].properties).toMatchObject({ job_template: "custom" });
  expect(named(sent, "agent_job_started")[0].properties).not.toHaveProperty("use_case_area");
  const defined = named(sent, "agent_job_defined")[0].properties;
  expect(typeof defined.capability_count_required).toBe("number");
  const matching = named(sent, "capability_matching_ran")[0].properties;
  expect(typeof matching.evidence_strategy).toBe("string");
  expect(typeof matching.candidate_count_considered).toBe("number");

  // Stay a while so a replay batch would have flushed if one were recording.
  await page.waitForTimeout(12_000);
  for (const s of sent) {
    expect(s.url, s.path).not.toContain("zebra42");
    expect(s.body, s.path).not.toContain("zebra42");
    expect(s.url, s.path).not.toContain("/builder?");
    expect(s.body, s.path).not.toContain("/builder?");
  }
});

test("a blueprint sends its template and use-case area, plus stack_composed", async ({ page }) => {
  test.skip(!DB, "needs the catalog (E2E_DATABASE_URL)");
  const sent = await captureMixpanel(page);
  await page.goto("/builder?example=company-intelligence");
  await page.getByTestId("consent-banner").getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => named(sent, "agent_job_started").length, { timeout: 20_000 }).toBe(1);
  expect(named(sent, "agent_job_started")[0].properties).toMatchObject({
    job_template: "company_intelligence",
    use_case_area: "market_intelligence",
  });
  await expect.poll(() => named(sent, "stack_composed").length, { timeout: 20_000 }).toBe(1);
  const composed = named(sent, "stack_composed")[0].properties;
  expect(composed.tools_selected_count).toBeGreaterThan(0);
  expect(Array.isArray(composed.evidence_level_breakdown)).toBe(true);
});

test("early access sends the email domain and role, never the address", async ({ page }, info) => {
  test.skip(!DB, "needs a database (E2E_DATABASE_URL)");
  const sent = await captureMixpanel(page);
  const n = [...info.project.name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 50, 3) + 200;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${n % 250}` });
  await page.goto("/early-access");
  await page.getByTestId("consent-banner").getByRole("button", { name: "Allow" }).click();
  const form = page.getByTestId("signup-form-full");
  const email = `mp-${info.project.name}-${Date.now().toString(36)}@example.com`;
  await form.getByLabel("Work email").fill(email);
  await form.getByLabel(/Your role/).selectOption("ai_engineer");
  await form.getByRole("button", { name: "Join the early-access list" }).click();
  await expect(page.getByTestId("form-success")).toBeVisible();

  await expect.poll(() => named(sent, "early_access_requested").length, { timeout: 20_000 }).toBe(1);
  const props = named(sent, "early_access_requested")[0].properties;
  expect(props).toMatchObject({ email_domain: "example.com", role: "ai_engineer" });
  expect(props).not.toHaveProperty("company_size_band");
  for (const s of sent) expect(s.body).not.toContain(email.split("@")[0]);
});

test("withdrawing on the privacy page stops sending and clears what Mixpanel stored", async ({ page }) => {
  const sent = await captureMixpanel(page);
  await page.goto("/privacy#product-analytics");
  await page.getByTestId("consent-banner").getByRole("button", { name: "Allow" }).click();
  const choice = page.getByTestId("analytics-choice");
  await expect(choice.getByTestId("analytics-choice-state")).toHaveText("allowed");
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("mp_")))).toBe(true);

  await choice.getByRole("button", { name: "Decline" }).click();
  await expect(choice.getByTestId("analytics-choice-state")).toHaveText("declined");
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("mp_"))))
    .toEqual([]);

  const before = sent.length;
  await page.goto("/");
  await page.waitForTimeout(6_000);
  expect(named(sent.slice(before), "landing_viewed")).toEqual([]);
  await expect(page.getByTestId("consent-banner")).toBeHidden();
});
