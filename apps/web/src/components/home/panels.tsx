import { Check, CircleCheck, CircleDashed, ExternalLink } from "lucide-react";
import { ProviderIdentity } from "@/components/catalog/provider-identity";
import type { Blueprint, ExampleTask, PILOT_STUDY as PilotStudyType } from "@/content/home";
import type { RegistrySnapshot } from "@/content/registry-snapshot-schema";
import { cn } from "@/lib/cn";
import { formatDate, formatInt, percent } from "@/lib/format";
import { PreviewSwitch, UiPanel } from "./feature-row";
import { StatusTag } from "./status-tag";
import { site } from "@/lib/site";

/* ── Registry breakdown (real data) ─────────────────────────────────── */
export function RegistryPanel({ snapshot }: { snapshot: RegistrySnapshot }) {
  const t = snapshot.totals;
  const share = (n: number) => percent(n, t.active);
  const bars = [
    { label: "Remote endpoint listed", value: t.withRemote, tone: "bg-accent" },
    { label: "Local package only", value: t.packageOnly, tone: "bg-text-subtle/50" },
  ];
  return (
    <UiPanel
      title="Official MCP Registry"
      meta={`Observed ${formatDate(snapshot.observedAt)}`}
      footer={
        <a
          href={snapshot.source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 hover:text-text"
        >
          Source: registry API, latest versions <ExternalLink aria-hidden className="size-3" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      }
    >
      <dl className="flex flex-col divide-y divide-border">
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-sm text-text-muted">Active servers listed</dt>
          <dd className="text-2xl font-bold tracking-tight">{formatInt(t.active)}</dd>
        </div>
        {bars.map((b, i) => (
          // dt/dd must be direct children of the row wrapper; the bar lives in the dd.
          <div key={b.label} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 py-3 text-sm">
            <dt className="text-text-muted">{b.label}</dt>
            <dd className="font-mono tabular">
              {formatInt(b.value)} <span className="text-text-subtle">({share(b.value)}%)</span>
            </dd>
            <dd aria-hidden className="col-span-2 mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className={cn("grow-x h-full rounded-full", b.tone)}
                style={{ width: `${share(b.value)}%`, ["--i" as string]: i }}
              />
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 py-3 text-sm">
          <dt className="text-text-muted">Remote servers declaring required credentials</dt>
          <dd className="font-mono tabular">{formatInt(t.remoteDeclaresRequiredHeaders)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 py-3 text-sm">
          <dt className="text-text-muted">Performance measurements in listings</dt>
          <dd className="font-medium text-warning">None</dd>
        </div>
      </dl>
    </UiPanel>
  );
}

/* ── Pilot study (design only, nothing measured) ───────────────────── */
export function PilotPanel({
  study,
  runs,
  snapshot,
  showReadiness = false,
}: {
  study: typeof PilotStudyType;
  runs: number;
  snapshot: RegistrySnapshot;
  /** Show each provider's hosted-endpoint status from the registry (study-design pages). */
  showReadiness?: boolean;
}) {
  const byProvider = new Map(snapshot.tracked.map((s) => [s.provider, s]));
  const d = study.design;
  const design: [number, string][] = [
    [d.tasks, "tasks"],
    [d.stacks, "stacks"],
    [d.models, "models"],
    [runs, "runs"],
  ];
  return (
    <UiPanel
      title={`Pilot study · ${study.title}`}
      meta={<StatusTag status="research_in_progress" />}
      footer={
        showReadiness
          ? `Study design v${study.version}. No runs have been executed yet. Hosted endpoints checked against the Official MCP Registry on ${formatDate(snapshot.observedAt)}.`
          : "Study design only: no runs yet. Results will be published with sample sizes, uncertainty and every failed run."
      }
    >
      <dl className="grid grid-cols-4 divide-x divide-border overflow-hidden rounded-md border border-border bg-canvas-2">
        {design.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse items-center gap-0.5 px-2 py-3">
            <dt className="text-2xs text-text-subtle">{label}</dt>
            <dd className="font-mono text-xl font-semibold tracking-tight tabular">{value}</dd>
          </div>
        ))}
      </dl>

      <ul className="mt-4 flex flex-col divide-y divide-border" aria-label="Candidate stacks">
        {study.stacks.map((stack) => (
          <li
            key={stack.id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[4rem_1fr_auto]"
          >
            <span className="text-sm font-medium">Stack {stack.id}</span>
            <span className="justify-self-end rounded-full border border-border px-2 py-0.5 text-2xs whitespace-nowrap text-text-muted sm:order-last">
              Planned
            </span>
            <ul
              className={cn(
                "col-span-2 flex min-w-0 sm:col-span-1",
                showReadiness ? "flex-col gap-2" : "flex-wrap items-center gap-x-2 gap-y-2",
              )}
            >
              {stack.providers.map((p, i) => {
                const entry = byProvider.get(p);
                const remote = Boolean(entry?.found && entry.remotes > 0);
                return (
                  <li key={p} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {i > 0 && !showReadiness && (
                      <span aria-hidden className="text-text-subtle">
                        +
                      </span>
                    )}
                    <ProviderIdentity name={p} size="sm" />
                    {showReadiness && (
                      <span className="flex items-center gap-1 text-2xs whitespace-nowrap text-text-subtle">
                        {remote ? (
                          <CircleCheck aria-hidden className="size-3 text-positive" />
                        ) : (
                          <CircleDashed aria-hidden className="size-3" />
                        )}
                        {remote ? "Hosted endpoint listed" : "Endpoint to verify"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-2xs text-text-subtle">Measured per run</span>
        {study.measureTags.map((m) => (
          <span key={m} className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-text-muted">
            {m}
          </span>
        ))}
      </div>
    </UiPanel>
  );
}

/* ── Stack Builder preview (our own blueprint content) ─────────────── */
export function BuilderPanel({ example, blueprint }: { example: ExampleTask; blueprint: Blueprint }) {
  const required = blueprint.required.length;
  return (
    <UiPanel
      title="Stack Builder"
      meta={<StatusTag status="live" />}
      footer="Blueprint preview. The builder matches it to real servers in the catalog, with alternatives and the evidence behind each pick."
    >
      <p className="text-xs text-text-subtle">Objective</p>
      <p className="mt-1 rounded-md border border-border bg-canvas-2 px-3 py-2.5 text-sm leading-relaxed">
        {example.intent}
      </p>
      <ul className="mt-4 flex flex-col gap-2.5 text-sm">
        {blueprint.required.map((c, i) => (
          <li key={c} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span
                style={{ ["--i" as string]: i }}
                className="pop-in flex size-5 items-center justify-center rounded-full bg-accent text-accent-fg"
              >
                <Check aria-hidden className="size-3" />
              </span>
              {c}
            </span>
            <span className="text-xs text-text-subtle">Required</span>
          </li>
        ))}
        {blueprint.optional.map((c) => (
          <li key={c} className="flex items-center justify-between gap-3 text-text-muted">
            <span className="flex items-center gap-2">
              <CircleDashed aria-hidden className="size-5 text-text-subtle" />
              {c}
            </span>
            <span className="text-xs text-text-subtle">Optional</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-border pt-3 text-sm">
        <span className="font-semibold">
          {required}/{required}
        </span>{" "}
        <span className="text-text-muted">required capabilities identified</span>
      </p>
    </UiPanel>
  );
}

/* ── Gateway policy preview (placeholders, clearly labelled) ───────── */
const GATEWAY_ROWS: { label: string; detail: string; on: boolean }[] = [
  { label: "Read-only by default", detail: "Write tools need explicit approval", on: true },
  { label: "a.search", detail: "Provider A · read-only", on: true },
  { label: "b.scrape", detail: "Provider B · read-only", on: true },
  { label: "c.write", detail: "Provider C · writes data", on: false },
];

export function GatewayPanel() {
  return (
    <UiPanel
      title="Gateway policy"
      meta="Preview"
      footer="Placeholder names and endpoint. The gateway is in development; credentials will be stored server-side only."
    >
      <ul className="flex flex-col divide-y divide-border">
        {GATEWAY_ROWS.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0">
              <span className={cn("block text-sm", row.label.includes(".") && "font-mono")}>{row.label}</span>
              <span className="block text-xs text-text-subtle">{row.detail}</span>
            </span>
            <PreviewSwitch on={row.on} label={row.label} />
          </li>
        ))}
      </ul>
      <p className="mt-3 truncate rounded-md border border-border bg-canvas-2 px-3 py-2 font-mono text-xs text-text-muted">
        https://gateway.example/mcp/stk_example0001
      </p>
    </UiPanel>
  );
}

/* ── Method: anatomy of a run ───────────────────────────────────────── */
const RUN_STEPS = [
  ["Task", "Versioned prompt, success criteria and rubric"],
  ["Agent", "Pinned model version, fixed prompt and budget"],
  ["Tools", "Only the stack under test is presented"],
  ["Evaluation", "Deterministic checks first, calibrated rubric otherwise"],
  ["Publication", "Sample sizes, failures, exclusions and limits"],
] as const;

export function RunPanel() {
  return (
    <UiPanel title={`Anatomy of an ${site.name} Lab run`} meta="Every run">
      <ol className="flex flex-col">
        {RUN_STEPS.map(([label, detail], i) => (
          <li key={label} className="relative grid grid-cols-[1.75rem_1fr] gap-3 pb-4 last:pb-1">
            {i < RUN_STEPS.length - 1 && (
              <span
                aria-hidden
                style={{ ["--i" as string]: i }}
                className="grow-y absolute bottom-0 left-[0.875rem] top-7 w-px bg-accent/40"
              />
            )}
            <span className="flex size-7 items-center justify-center rounded-full border border-border bg-canvas-2 font-mono text-2xs text-accent-text">
              {i + 1}
            </span>
            <span className="pt-0.5">
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-sm text-text-muted">{detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </UiPanel>
  );
}

/** Two-column check list (principles, publisher offerings). */
export function CheckList({ items, columns = 2 }: { items: readonly string[]; columns?: 1 | 2 }) {
  return (
    <ul className={cn("grid gap-x-8 gap-y-3 text-sm", columns === 2 && "sm:grid-cols-2")}>
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
