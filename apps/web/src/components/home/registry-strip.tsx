import type { RegistrySnapshot } from "@/content/registry-snapshot-schema";
import { formatInt } from "@/lib/format";

const LABEL: Record<string, string> = {
  npm: "npm",
  pypi: "PyPI",
  oci: "OCI",
  mcpb: "MCPB",
  nuget: "NuGet",
  cargo: "Cargo",
};

/** Where listed servers ship from: real package-registry counts from the snapshot. */
export function RegistryStrip({ snapshot }: { snapshot: RegistrySnapshot }) {
  const entries = Object.entries(snapshot.packagesByRegistry).sort((a, b) => b[1] - a[1]);
  return (
    <section aria-labelledby="ecosystem-heading" className="py-10 md:py-14">
      <div className="container-page">
        <h2 id="ecosystem-heading" className="text-center text-sm font-medium text-text-muted">
          Listed servers ship through every major package ecosystem
        </h2>
        <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
          {entries.map(([key, count]) => (
            <li key={key} className="flex flex-col items-center gap-0.5">
              <span className="text-2xl font-bold tracking-tight text-text-subtle">{LABEL[key] ?? key}</span>
              <span className="font-mono text-xs text-text-subtle tabular">{formatInt(count)} servers</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
