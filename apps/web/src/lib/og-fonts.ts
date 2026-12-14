import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Fonts for generated social images. They ship inside the app (assets/og,
 * SIL OFL 1.1) and every image route that uses them is listed in
 * `outputFileTracingIncludes` (next.config.ts).
 *
 * Rules (docs/RELEASE_CHECKLIST.md, Step 3 hotfix): never read through
 * `node_modules/...`, and never do I/O at module scope; call this inside the
 * image handler.
 */
let fontsPromise: Promise<[Buffer, Buffer]> | undefined;
export function loadOgFonts() {
  const dir = join(process.cwd(), "assets/og");
  fontsPromise ??= Promise.all([
    readFile(join(dir, "Geist-SemiBold.ttf")),
    readFile(join(dir, "GeistMono-Regular.ttf")),
  ]);
  return fontsPromise;
}

export const OG_FONTS = (sans: Buffer, mono: Buffer) => [
  { name: "Geist", data: sans, weight: 600 as const, style: "normal" as const },
  { name: "Geist Mono", data: mono, weight: 400 as const, style: "normal" as const },
];
