import { CircleAlert, CircleCheck } from "lucide-react";
import { MetricValue } from "@/components/data/metric";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { PILOT_STUDY as PilotStudyType } from "@/content/home";
import type { RegistrySnapshot } from "@/content/registry-snapshot-schema";
import { formatDate } from "@/lib/format";
import { StatusTag } from "./status-tag";

const NOT_MEASURED = { status: "unknown", reason: "not_measured" } as const;
const METRICS = ["Task success", "P95 latency", "Cost / success"] as const;

type Tracked = RegistrySnapshot["tracked"][number];

function registryLabel(entry: Tracked | undefined) {
  return entry?.found ? `${entry.name}@${entry.version}` : "not found in registry";
}

function EndpointStatus({ entry }: { entry: Tracked | undefined }) {
  const remote = Boolean(entry?.found && entry.remotes > 0);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      {remote ? (
        <CircleCheck aria-hidden className="size-3.5 shrink-0 text-positive" />
      ) : (
        <CircleAlert aria-hidden className="size-3.5 shrink-0 text-warning" />
      )}
      <span className={remote ? "text-text-muted" : "text-warning"}>
        {remote ? "Remote endpoint listed" : "No remote endpoint listed · needs a verified hosted endpoint"}
      </span>
    </span>
  );
}

export function PilotStudy({
  study,
  runs,
  snapshot,
}: {
  study: typeof PilotStudyType;
  runs: number;
  snapshot: RegistrySnapshot;
}) {
  const byProvider = new Map(snapshot.tracked.map((s) => [s.provider, s]));
  const d = study.design;
  const figures = [
    ["Tasks", d.tasks],
    ["Stacks", d.stacks],
    ["Models", d.models],
    ["Trials", d.trials],
    ["Runs", runs],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      {/* Study design: compact row on phones, one band on wider screens */}
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-[1.4fr_repeat(5,1fr)]">
        <div className="flex flex-col justify-between gap-3 bg-surface p-5">
          <div>
            <p className="eyebrow text-text-subtle">Pilot study · v{study.version}</p>
            <p className="mt-2 text-lg font-semibold tracking-tight">{study.title}</p>
          </div>
          <StatusTag status="research_in_progress" />
        </div>
        <dl className="grid grid-cols-5 gap-px sm:contents">
          {figures.map(([label, value]) => (
            <div key={label} className="flex flex-col justify-center gap-1 bg-surface px-3 py-4 sm:p-5">
              <dt className="text-xs text-text-muted sm:text-sm">{label}</dt>
              <dd
                className={`font-mono text-xl font-semibold tabular sm:text-2xl ${label === "Runs" ? "text-accent-text" : ""}`}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Phones: one card per configuration */}
      <ul className="flex flex-col gap-3 md:hidden" aria-label="Proposed pilot configurations">
        {study.stacks.map((stack) => (
          <li key={stack.id} className="rounded-lg border border-border bg-surface p-4">
            <p className="font-medium">Stack {stack.id}</p>
            <ul className="mt-3 flex flex-col gap-3">
              {stack.providers.map((p) => {
                const entry = byProvider.get(p);
                return (
                  <li key={p} className="flex flex-col gap-1">
                    <span className="text-sm text-text">{p}</span>
                    <span className="break-all font-mono text-2xs text-text-subtle">{registryLabel(entry)}</span>
                    <EndpointStatus entry={entry} />
                  </li>
                );
              })}
            </ul>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
              {METRICS.map((m) => (
                <div key={m}>
                  <dt className="text-text-subtle">{m}</dt>
                  <dd className="mt-0.5">
                    <MetricValue metric={NOT_MEASURED} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      {/* Wider screens: comparison table */}
      <div className="hidden md:block">
        <Table caption="Proposed pilot configurations and their status">
          <THead>
            <tr>
              <TH>Stack</TH>
              <TH>Providers (official registry entry)</TH>
              <TH>Endpoint</TH>
              {METRICS.map((m) => (
                <TH key={m} numeric>
                  {m}
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {study.stacks.map((stack) => (
              <TR key={stack.id}>
                <TD className="whitespace-nowrap font-medium">Stack {stack.id}</TD>
                <TD>
                  <ul className="flex flex-col gap-1">
                    {stack.providers.map((p) => (
                      <li key={p} className="whitespace-nowrap">
                        <span className="text-text">{p}</span>{" "}
                        <span className="font-mono text-2xs text-text-subtle">{registryLabel(byProvider.get(p))}</span>
                      </li>
                    ))}
                  </ul>
                </TD>
                <TD>
                  <ul className="flex flex-col gap-1">
                    {stack.providers.map((p) => (
                      <li key={p}>
                        <EndpointStatus entry={byProvider.get(p)} />
                      </li>
                    ))}
                  </ul>
                </TD>
                {METRICS.map((m) => (
                  <TD key={m} numeric>
                    <MetricValue metric={NOT_MEASURED} />
                  </TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <p className="max-w-3xl text-xs leading-relaxed text-text-subtle">
        No runs have been executed yet. Configurations are proposed and subject to verifying each provider&apos;s
        official endpoint, authentication and terms of use. Stack Lab does not execute local packages, so providers
        without a listed remote endpoint need a verified hosted endpoint before testing. Registry entries observed{" "}
        {formatDate(snapshot.observedAt)}.
      </p>
    </div>
  );
}
