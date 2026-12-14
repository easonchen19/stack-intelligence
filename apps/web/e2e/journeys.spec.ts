import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

/**
 * Release 01 user journeys end to end (docs/QA_REPORT.md, journeys A–C, F, G),
 * against the fixture catalog. D and E need the gateway and workspace, which
 * are not part of this release.
 */
const DB = process.env.E2E_DATABASE_URL;
test.skip(!DB, "Set E2E_DATABASE_URL to a local Postgres to run the journeys");

async function rows<T>(text: string, params: unknown[]): Promise<T[]> {
  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

let n = 0;
test.beforeEach(async ({ context }, info) => {
  await context.setExtraHTTPHeaders({
    "x-forwarded-for": `203.0.113.${((info.workerIndex * 17 + n++) % 250) + 1}`,
  });
});
const email = (tag: string) =>
  `journey-${tag}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@example.com`;
const pick = (page: Page, server: string) => page.locator(`[data-testid="stack-pick"][data-server="${server}"]`);

test("A: homepage intent → recommendation → customization → saved stack", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("What are you building?")
    .fill("An agent that searches the web and stores results in a database.");
  await page.getByRole("button", { name: "Find my stack" }).first().click();
  await expect(page).toHaveURL(/\/builder\?intent=/);
  await expect(page.getByTestId("coverage-count")).toHaveText("2/2 covered · 2 servers");
  // Customize: remove a server, see the gap, then save what remains.
  await pick(page, "com.example/notes-db")
    .getByRole("link", { name: /Remove from stack/ })
    .click();
  await expect(page.getByTestId("coverage-count")).toContainText("1/2 covered");
  await page.getByRole("button", { name: "Save stack" }).click();
  await expect(page).toHaveURL(/\/stacks\/stk_[a-z0-9]+\?saved=1$/);
  await expect(page.getByTestId("saved-servers")).toContainText("Example Search");
  await expect(page.getByTestId("saved-servers")).not.toContainText("Example Notes Database");
});

test("B: explore → server → tool → add to stack", async ({ page }) => {
  await page.goto("/explore");
  await page.getByRole("link", { name: "Example Search" }).first().click();
  await expect(page).toHaveURL(/\/explore\/com\.example\/search$/);
  await page.getByRole("link", { name: "web_search" }).first().click();
  await expect(page).toHaveURL(/\/tools\/com\.example\/search\/web_search$/);
  await page.getByRole("link", { name: "Start a stack with this tool" }).click();
  await expect(pick(page, "com.example/search")).toBeVisible();
});

test("C: research → benchmarks → methodology → stack builder", async ({ page }) => {
  await page.goto("/research");
  await page
    .getByRole("link", { name: /The state of the Official MCP Registry/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Official MCP Registry");
  await page.getByRole("link", { name: "Benchmarks", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("benchmarks");
  await expect(page.getByText("No benchmark results have been published yet.")).toBeVisible();
  await page.getByRole("link", { name: "compose a web research stack from the catalog" }).click();
  await expect(page).toHaveURL(/\/builder\?example=deep-research/);
  await expect(page.getByTestId("requirement-list")).toBeVisible();
  await expect(page.getByTestId("stack-panel")).not.toContainText("%");
});

test("F: publisher page → inquiry → stored", async ({ page }) => {
  const address = email("f");
  await page.goto("/publishers");
  await page.getByRole("link", { name: "Start a conversation" }).first().click();
  await expect(page).toHaveURL(/\/publishers\/submit$/);
  const form = page.getByTestId("publisher-form");
  await form.getByLabel("Company or project").fill("Journey Test Co");
  await form.getByLabel("Contact email").fill(address);
  await form.getByLabel("MCP server or documentation URL").fill("https://example.com/mcp");
  await form.getByRole("checkbox", { name: "Web search" }).check();
  await form.getByLabel("What would you like to explore?").selectOption("independent_evaluation");
  await form.getByRole("button", { name: /send/i }).click();
  await expect(page.getByTestId("form-success")).toBeVisible();
  const stored = await rows<{ status: string }>("select status from publisher_inquiries where email = $1", [address]);
  expect(stored).toEqual([{ status: "new" }]);
});

test("G: early access → stored → confirmation", async ({ page }) => {
  const address = email("g");
  await page.goto("/");
  await page.getByRole("link", { name: "Get early access" }).first().click();
  await expect(page).toHaveURL(/\/early-access$/);
  const form = page.getByTestId("signup-form-full");
  await form.getByLabel("Work email").fill(address);
  await form.getByRole("button", { name: "Join the early-access list" }).click();
  await expect(page.getByTestId("form-success")).toContainText(address);
  const stored = await rows<{ n: number }>("select count(*)::int as n from signups where email = $1", [address]);
  expect(stored[0]!.n).toBe(1);
});
