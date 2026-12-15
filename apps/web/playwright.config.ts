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
 * NEXT_PUBLIC_MIXPANEL_TOKEN must be the value the app was built with. With a
 * token, every test starts as a visitor who declined analytics (no banner);
 * e2e/mixpanel.spec.ts starts without a choice and intercepts Mixpanel's API.
 */
const MIXPANEL = Boolean(process.env.NEXT_PUBLIC_MIXPANEL_TOKEN);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DECLINED = { choice: "denied", v: 1, at: "2026-12-15T00:00:00.000Z" };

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
    baseURL: BASE_URL,
    trace: "off",
    ...(MIXPANEL
      ? {
          storageState: {
            cookies: [],
            origins: [
              {
                origin: BASE_URL,
                localStorage: [{ name: "optivio_analytics_consent", value: JSON.stringify(DECLINED) }],
              },
            ],
          },
        }
      : {}),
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
    url: BASE_URL,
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
