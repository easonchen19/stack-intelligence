import { defineConfig, devices } from "@playwright/test";
import { E2E_CRON_SECRET } from "./e2e/constants";

const PORT = Number(process.env.E2E_PORT ?? 3100);
/**
 * E2E_STANDALONE=1 runs against `.next/standalone` (from `pnpm build:standalone`):
 * a server that only contains traced files, like a deployed function bundle.
 * It catches "works locally, missing in production" bugs.
 */
const STANDALONE = process.env.E2E_STANDALONE === "1";
/**
 * E2E_DATABASE_URL (a local Postgres) enables the catalog tests: global setup
 * loads data/fixtures/catalog-fixture.json and the server reads from it.
 */
const DATABASE_URL = process.env.E2E_DATABASE_URL;

/**
 * Browser tests run against a production build. Run `pnpm build` first
 * (or `pnpm build:standalone` for standalone mode).
 * @playwright/test is pinned to match the browser build available in CI and
 * cloud dev containers.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 } } },
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 780 }, hasTouch: true } },
  ],
  webServer: {
    command: STANDALONE
      ? "node .next/standalone/apps/web/server.js"
      : `pnpm exec next start --port ${PORT} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: {
      SI_INTERNAL_ROUTES: "1",
      // Test-only secret for the maintenance endpoint (e2e/ops.spec.ts).
      CRON_SECRET: E2E_CRON_SECRET,
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      ...(DATABASE_URL ? { DATABASE_URL } : {}),
    },
    timeout: 60_000,
  },
});
