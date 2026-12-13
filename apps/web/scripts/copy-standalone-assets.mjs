// Standalone output does not include static client assets; copy them in so the
// standalone server can serve full pages (used by `pnpm build:standalone`).
import { cpSync, existsSync } from "node:fs";

const target = ".next/standalone/apps/web/.next/static";
if (!existsSync(".next/standalone/apps/web/server.js")) {
  console.error("No standalone build found. Run with NEXT_STANDALONE=1 next build first.");
  process.exit(1);
}
cpSync(".next/static", target, { recursive: true });
console.log(`Copied .next/static -> ${target}`);
