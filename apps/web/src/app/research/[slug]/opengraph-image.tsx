import { ImageResponse } from "next/og";
import { getPublication, PUBLICATIONS } from "@/content/research/publications";
import { formatDate } from "@/lib/format";
import { loadOgFonts, OG_FONTS } from "@/lib/og-fonts";
import { site } from "@/lib/site";

export const alt = `${site.name} research report`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return PUBLICATIONS.map((p) => ({ slug: p.slug }));
}

export default async function ResearchOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pub = getPublication(slug);
  const [sans, mono] = await loadOgFonts();
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#FBFBFD",
        color: "#06080C",
        padding: "64px 72px",
        fontFamily: "Geist",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ width: 34, height: 7, borderRadius: 3, background: "#6A3CF0" }} />
          <div style={{ width: 25, height: 7, borderRadius: 3, background: "#6A3CF0", opacity: 0.72 }} />
          <div style={{ width: 15, height: 7, borderRadius: 3, background: "#6A3CF0", opacity: 0.46 }} />
        </div>
        <div style={{ fontSize: 30, letterSpacing: -0.5 }}>{site.name.toLowerCase()}</div>
        <div style={{ fontFamily: "Geist Mono", fontSize: 20, color: "#5A2DE0", letterSpacing: 3, marginLeft: 16 }}>
          RESEARCH
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ fontSize: 64, lineHeight: 1.08, letterSpacing: -2, maxWidth: 1040 }}>
          {pub?.title ?? "Research"}
        </div>
        <div style={{ fontSize: 26, lineHeight: 1.35, color: "#3E4450", maxWidth: 1000 }}>{pub?.summary ?? ""}</div>
      </div>
      <div style={{ fontFamily: "Geist Mono", fontSize: 18, color: "#5F6672" }}>
        {pub ? `${pub.category} · Published ${formatDate(pub.publishedAt)} · Data: Official MCP Registry` : site.name}
      </div>
    </div>,
    { ...size, fonts: OG_FONTS(sans, mono) },
  );
}
