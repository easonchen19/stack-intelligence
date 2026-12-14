import { formatDate, formatInt } from "@/lib/format";
import rawData from "./data/mcp-registry-2026-12.json";
import { pct, RegistryReportData, share } from "./registry-report-schema";

/**
 * Everything the registry report says, computed from its dataset. The page and
 * the summary below render these strings; nothing is typed in by hand, so a
 * re-generated dataset updates every figure consistently.
 */
export const registryData: RegistryReportData = RegistryReportData.parse(rawData);

export type Finding = { id: string; figure: string; title: string; body: string };

export function transportCount(d: RegistryReportData, id: string): number {
  return d.transports.find((t) => t.id === id)?.servers ?? 0;
}

export function providerTotals(d: RegistryReportData) {
  return {
    providers: d.providers.length,
    own: d.providers.reduce((s, p) => s + p.own, 0),
    thirdParty: d.providers.reduce((s, p) => s + p.thirdParty, 0),
  };
}

export function singleServerNamespaces(d: RegistryReportData): number {
  return d.namespaces.sizes.find((b) => b.bucket === "1")?.namespaces ?? 0;
}

export function registryFindings(d: RegistryReportData = registryData): Finding[] {
  const active = d.totals.active;
  const remote = d.access.remote;
  const p = providerTotals(d);
  const ns1 = singleServerNamespaces(d);
  return [
    {
      id: "remote-first",
      figure: pct(share(remote, active)),
      title: "Most servers are hosted, and on the current transport",
      body:
        `${formatInt(remote)} of ${formatInt(active)} active servers list at least one hosted endpoint; ` +
        `${pct(share(d.access.packagesOnly, active))} are distributed only as packages that run locally. ` +
        `Of hosted servers, ${pct(share(transportCount(d, "streamable_http"), remote))} support Streamable HTTP and ` +
        `${pct(share(transportCount(d, "sse"), remote))} still list the legacy HTTP+SSE transport.`,
    },
    {
      id: "long-tail",
      figure: pct(share(ns1, d.totals.namespaces)),
      title: "A long tail of one-server publishers, and a few bulk publishers",
      body:
        `${formatInt(ns1)} of ${formatInt(d.totals.namespaces)} namespaces publish exactly one server. ` +
        `At the other end, the ten largest namespaces account for ${pct(share(d.namespaces.top10Servers, active))} ` +
        `of all active servers, and the largest alone publishes ${formatInt(d.namespaces.largest)}.`,
    },
    {
      id: "names",
      figure: `${formatInt(p.thirdParty)} : ${formatInt(p.own)}`,
      title: "A familiar name is not provenance",
      body:
        `For ${p.providers} well-known providers, ${formatInt(p.thirdParty)} entries published outside the ` +
        `provider's own namespace use its name, against ${formatInt(p.own)} entries the providers publish themselves. ` +
        `Many are legitimate community integrations; none is official because of its name.`,
    },
    {
      id: "churn",
      figure: pct(share(d.recency.last30Days, active)),
      title: "The registry changes quickly",
      body:
        `${pct(share(d.recency.last30Days, active))} of active servers list a version published in the 30 days before ` +
        `our snapshot, and ${pct(share(d.recency.last90Days, active))} in the last 90 days. ` +
        `The earliest listed version dates from ${formatDate(d.recency.earliest)}.`,
    },
    {
      id: "no-tools",
      figure: "0",
      title: "Registry entries describe servers, not tools",
      body:
        `No registry entry lists the tools its server exposes, so tool-level comparison needs observation: an ` +
        `authorized tools/list call against each endpoint. So far we have observed ${formatInt(d.tools.toolsObserved)} ` +
        `tools on ${formatInt(d.tools.serversWithObservedTools)} approved ` +
        `${d.tools.serversWithObservedTools === 1 ? "server" : "servers"}.`,
    },
  ];
}

/** Calendar quarters of the listed version's publication date. */
export function versionQuarters(
  d: RegistryReportData = registryData,
): { key: string; label: string; servers: number }[] {
  const out = new Map<string, { key: string; label: string; servers: number }>();
  const lastMonth = d.recency.byMonth.at(-1)?.month;
  for (const m of d.recency.byMonth) {
    const [y, mo] = m.month.split("-").map(Number) as [number, number];
    const q = Math.floor((mo - 1) / 3) + 1;
    const key = `${y}-Q${q}`;
    const entry = out.get(key) ?? { key, label: `Q${q} ${y}`, servers: 0 };
    entry.servers += m.servers;
    out.set(key, entry);
  }
  const rows = [...out.values()];
  const last = rows.at(-1);
  if (last && lastMonth) last.label = `${last.label} (to ${formatDate(d.snapshot.observedAt)})`;
  return rows;
}
