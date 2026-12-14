import Link from "next/link";
import { builderHref, transitions, type BuilderState } from "@/builder/state";
import { INELIGIBLE_LABELS, RANK_SIGNAL_LABELS, type Recommendation } from "@/builder/types";
import { serverHref } from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { Badge } from "@/components/ui/badge";

const capName = (slug: string) => getCapability(slug)?.name ?? slug;

function Block({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-border bg-surface p-4">
      <h2 id={id} className="text-sm font-semibold text-text">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function EvidencePanel({ state, rec }: { state: BuilderState; rec: Recommendation }) {
  const titleOf = (name: string) =>
    rec.picks.find((p) => p.server.name === name)?.server.title ??
    Object.values(rec.alternatives)
      .flat()
      .find((a) => a.server.name === name)?.server.title ??
    name;
  const withAlternatives = rec.coverage.filter((c) => (rec.alternatives[c.capability] ?? []).length > 0);

  return (
    <div className="flex flex-col gap-5" data-testid="evidence-panel">
      <Block title="Alternatives" id="alternatives-heading">
        {withAlternatives.length === 0 ? (
          <p className="text-sm text-text-muted">No other eligible servers cover these capabilities.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {withAlternatives.map((c) => (
              <div key={c.capability}>
                <h3 className="text-xs font-medium text-text-muted">{capName(c.capability)}</h3>
                <ul className="mt-2 flex flex-col gap-2">
                  {(rec.alternatives[c.capability] ?? []).slice(0, 3).map((a) => (
                    <li
                      key={a.server.name}
                      className="rounded-md border border-border px-3 py-2"
                      data-testid="alternative"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={serverHref(a.server.name)}
                          className="min-w-0 truncate text-sm text-text hover:text-accent-text"
                        >
                          {a.server.title ?? a.server.name}
                        </Link>
                        {c.coveredBy && (
                          <Link
                            href={builderHref(state, transitions.replaceServer(state, c.coveredBy, a.server.name))}
                            scroll={false}
                            className="inline-flex min-h-6 shrink-0 items-center text-xs text-accent-text underline-offset-4 hover:underline"
                          >
                            Use instead
                            <span className="sr-only">
                              {" "}
                              of {titleOf(c.coveredBy)} for {capName(c.capability)}
                            </span>
                          </Link>
                        )}
                      </div>
                      <p className="mt-0.5 truncate font-mono text-2xs text-text-subtle">{a.server.name}</p>
                      {a.signals.length > 0 && (
                        <p className="mt-1 text-2xs text-text-subtle">
                          {a.signals.map((s) => RANK_SIGNAL_LABELS[s]).join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="text-xs leading-relaxed text-text-subtle">
              Covering the same capability doesn&apos;t make two servers interchangeable: their tools, inputs and limits
              differ.
            </p>
          </div>
        )}
      </Block>

      {rec.alternativeStacks.length > 0 && (
        <Block title="Alternative stacks" id="alt-stacks-heading">
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[16rem] table-fixed text-left text-xs">
              <caption className="sr-only">Alternative stacks compared by coverage and evidence signals</caption>
              <thead className="text-text-subtle">
                <tr>
                  <th scope="col" className="px-1 py-1 font-medium">
                    Without
                  </th>
                  <th scope="col" className="w-16 px-1 py-1 text-right font-medium">
                    Covered
                  </th>
                  <th scope="col" className="w-17 px-1 py-1 text-right font-medium">
                    Reviewed
                  </th>
                  <th scope="col" className="w-12 px-1 py-1 font-medium">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rec.alternativeStacks.map((a) => (
                  <tr key={a.without} data-testid="alternative-stack">
                    <th scope="row" className="truncate px-1 py-2 font-normal text-text" title={titleOf(a.without)}>
                      {titleOf(a.without)}
                    </th>
                    <td className="px-1 py-2 text-right font-mono tabular text-text">
                      {a.covered}/{rec.coverage.length}
                    </td>
                    <td className="px-1 py-2 text-right font-mono tabular text-text">{a.reviewedMappings}</td>
                    <td className="px-1 py-2 text-right">
                      <Link
                        href={builderHref(state, transitions.removeServer(state, a.without))}
                        scroll={false}
                        className="text-accent-text underline underline-offset-4 hover:decoration-2"
                      >
                        Open<span className="sr-only"> the stack without {titleOf(a.without)}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-text-subtle">
            Each row drops one server and recomposes. “Reviewed” counts capabilities covered by reviewed mappings.
          </p>
        </Block>
      )}

      {rec.excluded.length > 0 && (
        <Block title={`Excluded · ${rec.excluded.length}`} id="excluded-heading">
          <ul className="flex flex-col gap-2 text-sm" data-testid="excluded">
            {rec.excluded.map((e) => (
              <li key={e.server.name}>
                <Link href={serverHref(e.server.name)} className="text-text hover:text-accent-text">
                  {e.server.title ?? e.server.name}
                </Link>{" "}
                <span className="text-xs text-text-subtle">
                  {e.pinned ? "added by you" : null}
                  {e.pinned && e.capability ? " · " : null}
                  {e.capability ? `for ${capName(e.capability)}` : null}
                </span>
                <p className="mt-0.5 text-xs text-text-muted">{INELIGIBLE_LABELS[e.reason]}</p>
              </li>
            ))}
          </ul>
        </Block>
      )}

      <Block title="How this stack was built" id="method-heading">
        <ol className="flex list-decimal flex-col gap-1.5 pl-4 text-xs leading-relaxed text-text-muted">
          <li>Your objective is read into capabilities, each tied to your words.</li>
          <li>Candidates come only from the Official MCP Registry catalog we mirror.</li>
          <li>Servers without a hosted endpoint, or not active, are excluded, with the reason shown.</li>
          <li>
            The fewest servers that cover every capability are chosen. Ties break on named evidence: reviewed mappings,
            observed tools, verified publishers.
          </li>
          <li>Nothing is scored. Cost, latency and quality are not measured yet, so they never appear as numbers.</li>
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone="outline">Engine {rec.engine}</Badge>
          <Badge tone="outline">Benchmark-tested: none yet</Badge>
        </div>
      </Block>
    </div>
  );
}
