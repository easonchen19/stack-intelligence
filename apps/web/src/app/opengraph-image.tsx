import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { registrySnapshot } from "@/content/home";
import { formatDate, formatInt, percent } from "@/lib/format";
import { site } from "@/lib/site";

export const alt = `${site.name}: Better agents start with better tools.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Fonts ship inside the app (assets/og, SIL OFL 1.1) and are listed in
 * `outputFileTracingIncludes`, so they exist wherever the server runs.
 *
 * Two rules learned the hard way (see docs/RELEASE_CHECKLIST.md, Step 3 hotfix):
 * - Never read files through `node_modules/...` paths: with pnpm those are
 *   symlinks, and deployed function bundles keep only the real store path.
 * - Never do I/O at module scope here: every page's metadata imports this
 *   module, including pages rendered on demand (e.g. /builder).
 */
const FONT_DIR = join(process.cwd(), "assets/og");
let fontsPromise: Promise<[Buffer, Buffer]> | undefined;
function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(join(FONT_DIR, "Geist-SemiBold.ttf")),
    readFile(join(FONT_DIR, "GeistMono-Regular.ttf")),
  ]);
  return fontsPromise;
}

/** Social preview; figures come from the attributed registry snapshot. */
export default async function OpengraphImage() {
  const [sans, mono] = await loadFonts();
  const t = registrySnapshot.totals;
  const figures = [
    [formatInt(t.active), "active MCP servers listed"],
    [formatInt(t.namespaces), "publisher namespaces"],
    [`${percent(t.withRemote, t.active)}%`, "offer a remote endpoint"],
  ];

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#0B1014",
        color: "#F1F4F2",
        padding: "64px 72px",
        fontFamily: "Geist",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ width: 34, height: 7, borderRadius: 3, background: "#A5ED83" }} />
          <div style={{ width: 25, height: 7, borderRadius: 3, background: "#A5ED83", opacity: 0.72 }} />
          <div style={{ width: 15, height: 7, borderRadius: 3, background: "#A5ED83", opacity: 0.46 }} />
        </div>
        <div style={{ fontSize: 30, letterSpacing: -0.5 }}>stack intelligence</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontFamily: "Geist Mono", fontSize: 22, color: "#A5ED83", letterSpacing: 3 }}>
          INDEPENDENT INTELLIGENCE FOR AI AGENTS
        </div>
        <div style={{ fontSize: 76, lineHeight: 1.05, letterSpacing: -2.5, maxWidth: 900 }}>
          Better agents start with better tools.
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 16 }}>
          {figures.map(([value, label]) => (
            <div
              key={label}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                border: "1px solid #28343D",
                background: "#141E25",
                borderRadius: 12,
                padding: "18px 22px",
              }}
            >
              <div style={{ fontSize: 40, letterSpacing: -1 }}>{value}</div>
              <div style={{ fontSize: 20, color: "#9BA9B3" }}>{label}</div>
            </div>
          ))}
        </div>
        <div style={{ fontFamily: "Geist Mono", fontSize: 16, color: "#7F8E98" }}>
          {`Source: Official MCP Registry, observed ${formatDate(registrySnapshot.observedAt)} · Compare · Compose · Connect`}
        </div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Geist", data: sans, weight: 600, style: "normal" },
        { name: "Geist Mono", data: mono, weight: 400, style: "normal" },
      ],
    },
  );
}
