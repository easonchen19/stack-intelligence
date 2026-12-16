import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const theme of ["dark", "light"] as const) {
  for (const path of [
    "/",
    "/builder?example=company-intelligence",
    "/dev/components",
    "/research",
    "/research/state-of-the-mcp-registry-december-2026",
    "/research/how-ai-agents-discover-and-select-tools",
    "/research/agent-capability-intelligence-supply-demand-discovery",
    "/research/what-it-costs-to-show-an-agent-its-tools",
    "/research/how-an-ai-agent-chooses-between-look-alike-tools",
    "/benchmarks",
    "/methodology",
    "/publishers",
    "/publishers/submit",
    "/early-access",
    "/docs",
    "/privacy",
  ]) {
    test(`no WCAG A/AA violations on ${path} (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("si-theme", t), theme);
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}
