// Standalone output does not include static client assets or public/ (a CDN
// serves those in production); copy them in so the standalone server can serve
// full pages and downloads (used by `pnpm build:standalone`).
import { cpSync, existsSync } from "node:fs";

const target = ".next/standalone/apps/web/.next/static";
if (!existsSync(".next/standalone/apps/web/server.js")) {
  console.error("No standalone build found. Run with NEXT_STANDALONE=1 next build first.");
  process.exit(1);
}
cpSync(".next/static", target, { recursive: true });
console.log(`Copied .next/static -> ${target}`);
if (existsSync("public")) {
  cpSync("public", ".next/standalone/apps/web/public", { recursive: true });
  console.log("Copied public -> .next/standalone/apps/web/public");
}
