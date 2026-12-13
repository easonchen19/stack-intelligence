import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

/**
 * When E2E_DATABASE_URL is set, load the synthetic catalog fixture into that
 * (local) database before the browser tests run. The loader refuses
 * non-local databases, so this can never touch production data.
 */
export default function globalSetup() {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) return;
  const fixture = resolve(__dirname, "../../../data/fixtures/catalog-fixture.json");
  execFileSync("pnpm", ["exec", "tsx", "scripts/catalog.ts", "load-fixture", fixture], {
    cwd: resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
}
