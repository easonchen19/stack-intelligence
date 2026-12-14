import Link from "next/link";
import { ArrowUpRight, CircleAlert, Pin } from "lucide-react";
import { builderHref, transitions, type BuilderState } from "@/builder/state";
import { INELIGIBLE_LABELS, RANK_SIGNAL_LABELS, type Recommendation, type StackPick } from "@/builder/types";
import { serverHref, toolHref } from "@/catalog/explore-params";
import { getCapability } from "@/catalog/taxonomy";
import { ProviderIdentity } from "@/components/catalog/provider-identity";
import { EvidenceBadge } from "@/components/evidence/evidence-badge";
import { EmptyState, Notice } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

const capName = (slug: string) => getCapability(slug)?.name ?? slug;

function Coverage({ rec }: { rec: Recommendation }) {
  const covered = rec.coverage.filter((c) => c.coveredBy).length;
  const titleOf = (name: string) => rec.picks.find((p) => p.server.name === name)?.server.title ?? name;
  return (
    <section aria-labelledby="coverage-heading" className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id="coverage-heading" className="text-sm font-semibold text-text">
          Capability coverage
        </h2>
        <p className="font-mono text-sm tabular text-text" data-testid="coverage-count">
          {covered}/{rec.coverage.length} covered · {rec.picks.length} server{rec.picks.length === 1 ? "" : "s"}
        </p>
      </div>
      <ul className="divide-y divide-border">
        {rec.coverage.map((c) => (
          <li
            key={c.capability}
            className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 text-sm"
          >
            <span className="truncate text-text">{capName(c.capability)}</span>
            <span aria-hidden className="text-text-subtle">
              →
            </span>
            {c.coveredBy ? (
              <span className="truncate text-text-muted">
                <span className="sr-only">covered by </span>
                {titleOf(c.coveredBy)}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium text-warning" data-testid="uncovered">
                <CircleAlert aria-hidden className="size-4" /> Not covered
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ToolList({ pick, state }: { pick: StackPick; state: BuilderState }) {
  const s = pick.server;
  if (s.tools.length === 0) {
    return (
      <p className="text-xs leading-relaxed text-text-subtle">
        Tools not observed yet. We list a server&apos;s tools only from its own tools/list on an approved endpoint;
        you&apos;ll choose tools when this server is connected.
      </p>
    );
  }
  const selected = new Set(pick.selectedTools);
  return (
    <ul className="flex flex-col gap-1.5" aria-label={`Tools on ${s.title ?? s.name}`}>
      {s.tools.map((t) => {
        const on = selected.has(t.name);
        const next = on ? pick.selectedTools.filter((n) => n !== t.name) : [...pick.selectedTools, t.name];
        const last = on && next.length === 0;
        return (
          <li key={t.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  on ? "bg-accent-text" : "border border-border-strong bg-transparent",
                )}
              />
              <Link
                href={toolHref(s.name, t.name)}
                className="block truncate py-1 font-mono text-xs text-text hover:text-accent-text"
              >
                {t.name}
              </Link>
              <span className="text-2xs text-text-subtle">{on ? "selected" : "not selected"}</span>
            </span>
            {!last && (
              <Link
                href={builderHref(state, transitions.setTools(state, s.name, next))}
                scroll={false}
                className="inline-flex min-h-6 shrink-0 items-center text-xs text-accent-text underline-offset-4 hover:underline"
              >
                {on ? "Deselect" : "Select"}
                <span className="sr-only"> {t.name}</span>
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PickCard({ pick, state }: { pick: StackPick; state: BuilderState }) {
  const s = pick.server;
  return (
    <article
      className="rounded-lg border border-border bg-surface p-4 sm:p-5"
      data-testid="stack-pick"
      data-server={s.name}
      aria-labelledby={`pick-${s.name}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <ProviderIdentity name={s.title ?? s.name} namespace={s.namespace} />
          <h3 id={`pick-${s.name}`} className="sr-only">
            {s.title ?? s.name}
          </h3>
          <p className="mt-1 truncate font-mono text-xs text-text-subtle">
            {s.name} · v{s.version}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pick.pinned && (
            <Badge tone="accent">
              <Pin aria-hidden className="size-3" /> Kept by you
            </Badge>
          )}
          <EvidenceBadge level="candidate" />
        </div>
      </div>

      {pick.role === "pinned_unused" ? (
        <p className="mt-4 text-sm text-text-muted">
          You added this server. It covers none of the requested capabilities.
        </p>
      ) : (
        <dl className="mt-4 flex flex-col gap-2">
          {pick.covers.map((m) => (
            <div key={m.capability} className="text-sm">
              <dt className="flex flex-wrap items-center gap-2 font-medium text-text">
                {capName(m.capability)}
                <Badge tone={m.method === "curated" ? "positive" : "outline"}>
                  {m.method === "curated" ? "Reviewed mapping" : "Keyword match"}
                </Badge>
              </dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-text-muted">{m.evidence}</dd>
            </div>
          ))}
        </dl>
      )}

      {pick.signals.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Why it ranks here">
          {pick.signals.map((sig) => (
            <li key={sig}>
              <Badge tone="neutral">{RANK_SIGNAL_LABELS[sig]}</Badge>
            </li>
          ))}
        </ul>
      )}
      {pick.tiedWith.length > 0 && (
        <p className="mt-2 text-xs text-text-subtle" data-testid="tie-note">
          No evidence separates this from {pick.tiedWith.length} other candidate{pick.tiedWith.length === 1 ? "" : "s"};
          it was picked alphabetically. Compare the alternatives.
        </p>
      )}

      <div className="mt-4 border-t border-border pt-4">
        <h4 className="text-xs font-medium text-text-muted">Tools</h4>
        <div className="mt-2">
          <ToolList pick={pick} state={state} />
        </div>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-border pt-4 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-text-subtle">Endpoint</dt>
          <dd className="mt-0.5 text-text">
            {s.hasRemote ? `Hosted · ${s.remoteTransports.join(", ").replace(/_/g, " ")}` : "Local package only"}
          </dd>
        </div>
        <div>
          <dt className="text-text-subtle">Credentials</dt>
          <dd className="mt-0.5 text-text">
            {s.credentialsDeclared ? "Declared in registry" : "None declared (sign-in may still apply)"}
          </dd>
        </div>
        <div>
          <dt className="text-text-subtle">Benchmark</dt>
          <dd className="mt-0.5 text-text">Not tested yet</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Link
          href={serverHref(s.name)}
          className="inline-flex items-center gap-1 text-accent-text underline-offset-4 hover:underline"
        >
          Server details <ArrowUpRight aria-hidden className="size-3.5" />
        </Link>
        <Link
          href={builderHref(state, transitions.removeServer(state, s.name))}
          scroll={false}
          className="text-text-muted underline-offset-4 hover:text-text hover:underline"
        >
          Remove from stack<span className="sr-only"> ({s.title ?? s.name})</span>
        </Link>
      </div>
    </article>
  );
}

function PinnedExcluded({ rec }: { rec: Recommendation }) {
  const items = rec.excluded.filter((e) => e.pinned);
  if (items.length === 0) return null;
  return (
    <Notice tone="warning" title="A server you added can't be used">
      <ul className="flex flex-col gap-1" data-testid="pinned-excluded">
        {items.map((e) => (
          <li key={e.server.name}>
            <span className="font-medium text-text">{e.server.title ?? e.server.name}</span>:{" "}
            {INELIGIBLE_LABELS[e.reason]}
          </li>
        ))}
      </ul>
    </Notice>
  );
}

export function StackPanel({ state, rec, save }: { state: BuilderState; rec: Recommendation; save: React.ReactNode }) {
  const uncovered = rec.coverage.filter((c) => !c.coveredBy);
  if (rec.requirements.capabilities.length === 0 && rec.picks.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <PinnedExcluded rec={rec} />
        <EmptyState
          title={state.intent ? "No capabilities recognized yet" : "Describe what your agent should do"}
          description={
            state.intent
              ? "We couldn't match your objective to a capability. Rephrase it, or add a capability from the list."
              : "Write a sentence or two about your agent's job, or start from an example."
          }
          action={{ label: "Browse starter stacks", href: "/stacks" }}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5" data-testid="stack-panel">
      <PinnedExcluded rec={rec} />
      <Coverage rec={rec} />
      {uncovered.length > 0 && (
        <Notice tone="warning" title="Missing capabilities">
          No eligible server in the catalog covers {uncovered.map((c) => capName(c.capability)).join(", ")}
          {rec.excluded.some((e) => uncovered.some((u) => u.capability === e.capability))
            ? ". Some candidates were excluded; see why in Evidence."
            : "."}{" "}
          Your agent will need another way to do this.
        </Notice>
      )}
      <ul className="flex flex-col gap-4" aria-label="Recommended servers">
        {rec.picks.map((p) => (
          <li key={p.server.name}>
            <PickCard pick={p} state={state} />
          </li>
        ))}
      </ul>
      {state.skip.length > 0 && (
        <p className="text-sm text-text-muted" data-testid="removed-servers">
          Removed by you:{" "}
          {state.skip.map((name, i) => (
            <span key={name}>
              {i > 0 && ", "}
              <span className="font-mono text-xs">{name}</span>{" "}
              <Link
                href={builderHref(state, transitions.restoreServer(state, name))}
                scroll={false}
                className="text-accent-text underline underline-offset-4 hover:decoration-2"
              >
                Restore<span className="sr-only"> {name}</span>
              </Link>
            </span>
          ))}
        </p>
      )}
      {save}
    </div>
  );
}
