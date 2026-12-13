import type { RegistrySnapshot } from "@/content/registry-snapshot-schema";
import { formatDate, formatInt, percent } from "@/lib/format";

/** Compact, real stat row under the hero (source and date always shown). */
export function HeroStats({ snapshot }: { snapshot: RegistrySnapshot }) {
  const t = snapshot.totals;
  const stats = [
    [formatInt(t.active), "MCP servers listed"],
    [formatInt(t.namespaces), "publishers"],
    [`${percent(t.withRemote, t.active)}%`, "remote-ready"],
  ];
  return (
    <div>
      <dl className="flex flex-wrap gap-x-10 gap-y-4">
        {stats.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="text-xl font-bold tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-text-subtle">
        Official MCP Registry, latest versions, observed {formatDate(snapshot.observedAt)}.
      </p>
    </div>
  );
}
