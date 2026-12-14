import Link from "next/link";
import { Plus, X } from "lucide-react";
import { builderHref, MAX_INTENT, transitions, type BuilderState } from "@/builder/state";
import { PRIORITIES, PRIORITY_LABELS, type Recommendation } from "@/builder/types";
import { CAPABILITIES, getCapability } from "@/catalog/taxonomy";
import { Notice } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { StateFields } from "./state-fields";

const PRIORITY_HINTS: Record<string, string> = {
  quality: "Prefer reviewed mappings and observed tools",
  simplicity: "Fewest servers, fewest declared credentials",
  cost: "Not measured yet",
  speed: "Not measured yet",
};

function PanelSection({ title, children, id }: { title: string; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="border-t border-border pt-5 first:border-t-0 first:pt-0">
      <h2 id={id} className="eyebrow text-text-muted">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** The objective editor. Rendered even when the catalog is unavailable, so typed input is never lost. */
export function ObjectiveForm({ state }: { state: BuilderState }) {
  return (
    <form action="/builder" method="get" className="flex flex-col gap-3">
      <label htmlFor="builder-intent" className="sr-only">
        What should your agent do?
      </label>
      <textarea
        id="builder-intent"
        name="intent"
        defaultValue={state.intent}
        maxLength={MAX_INTENT}
        rows={4}
        placeholder="An agent that researches companies, extracts pricing, and tracks competitor changes…"
        className="w-full resize-y rounded-md border border-border bg-surface px-3 py-2 text-sm leading-relaxed text-text placeholder:text-text-subtle focus-visible:border-accent-text focus-visible:outline-none"
      />
      {state.priority && <input type="hidden" name="priority" value={state.priority} />}
      {state.local && <input type="hidden" name="local" value="1" />}
      {state.stack && <input type="hidden" name="stack" value={state.stack} />}
      <Button type="submit" size="sm" className="self-start">
        Update stack
      </Button>
    </form>
  );
}

export function RequirementsPanel({ state, rec }: { state: BuilderState; rec: Recommendation }) {
  const req = rec.requirements;
  const requested = new Set(req.capabilities.map((c) => c.capability));
  const addable = CAPABILITIES.filter((c) => !requested.has(c.slug));
  const method = req.decomposition;

  return (
    <div className="flex flex-col gap-6" data-testid="requirements-panel">
      <PanelSection title="Objective" id="objective-heading">
        <ObjectiveForm state={state} />
        <p className="mt-3 text-xs leading-relaxed text-text-subtle" data-testid="decomposition-method">
          {method.method === "llm"
            ? `Read by ${method.note ?? "an LLM"}, limited to our capability list and checked against your words.`
            : "Read by keyword rules (no AI model). Each capability shows the words that triggered it."}
          {method.method === "rules" && method.note ? ` ${method.note}.` : ""}
        </p>
      </PanelSection>

      <PanelSection title={`Capabilities · ${req.capabilities.length}`} id="capabilities-heading">
        {req.capabilities.length === 0 ? (
          <p className="text-sm text-text-muted">None yet. Describe the job above, or add a capability below.</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="requirement-list">
            {req.capabilities.map((c) => {
              const cap = getCapability(c.capability);
              return (
                <li
                  key={c.capability}
                  className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text">{cap?.name ?? c.capability}</p>
                    <p className="mt-0.5 truncate text-xs text-text-subtle">
                      {c.source.kind === "objective"
                        ? `from “${c.source.phrase}”`
                        : c.source.kind === "user"
                          ? "added by you"
                          : c.source.note}
                    </p>
                  </div>
                  <Link
                    href={builderHref(state, transitions.removeCapability(state, c.capability))}
                    scroll={false}
                    className="-mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded text-text-muted hover:bg-surface-2 hover:text-text"
                  >
                    <X aria-hidden className="size-4" />
                    <span className="sr-only">Remove {cap?.name ?? c.capability}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {req.suggestions.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-text-subtle">Often paired with these</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {req.suggestions.slice(0, 6).map((slug) => (
                <li key={slug}>
                  <Link
                    href={builderHref(state, transitions.addCapability(state, slug))}
                    scroll={false}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-border-strong px-2 text-xs text-text-muted hover:border-accent-text hover:text-text"
                  >
                    <Plus aria-hidden className="size-3.5" />
                    <span className="sr-only">Add </span>
                    {getCapability(slug)?.name ?? slug}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {addable.length > 0 && (
          <form action="/builder" method="get" className="mt-4 flex gap-2">
            <StateFields state={state} />
            <label htmlFor="add-capability" className="sr-only">
              Add a capability
            </label>
            <select
              id="add-capability"
              name="cap"
              defaultValue=""
              required
              className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-sm text-text"
            >
              <option value="" disabled>
                Add a capability…
              </option>
              {addable.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="secondary">
              Add
            </Button>
          </form>
        )}
      </PanelSection>

      {req.agentHandled.length > 0 && (
        <PanelSection title="Handled by your agent" id="agent-handled-heading">
          <ul className="flex flex-col gap-1.5 text-sm text-text-muted" data-testid="agent-handled">
            {req.agentHandled.map((a) => (
              <li key={a.label}>
                <span className="text-text">{a.label}</span>{" "}
                <span className="text-xs text-text-subtle">(“{a.phrase}”)</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-text-subtle">
            Your agent&apos;s own model does this; no tool is added for it.
          </p>
        </PanelSection>
      )}

      {req.writeNeeds.length > 0 && (
        <Notice tone="warning" title="Write access implied">
          <span data-testid="write-needs">
            {req.writeNeeds.map((w) => `“${w.phrase}”`).join(", ")}. Tools that change external systems stay off by
            default in our gateway. You&apos;ll turn them on explicitly when you connect.
          </span>
        </Notice>
      )}

      <PanelSection title="Priority" id="priority-heading">
        <ul className="grid grid-cols-2 gap-2">
          {PRIORITIES.map((p) => {
            const active = req.priority === p;
            return (
              <li key={p}>
                <Link
                  href={builderHref(state, { priority: p })}
                  scroll={false}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex h-full flex-col rounded-md border px-2.5 py-2 text-sm",
                    active
                      ? "border-accent-text/50 bg-accent-soft text-text"
                      : "border-border bg-surface text-text-muted hover:border-border-strong hover:text-text",
                  )}
                >
                  <span className="font-medium">{PRIORITY_LABELS[p]}</span>
                  <span className="mt-0.5 text-2xs text-text-subtle">{PRIORITY_HINTS[p]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {rec.priorityUnmeasured && (
          <p className="mt-3 text-xs leading-relaxed text-text-subtle" data-testid="priority-unmeasured">
            Cost and latency haven&apos;t been measured for these candidates, so this priority can&apos;t change the
            order yet. You&apos;re seeing the evidence-quality order.
          </p>
        )}
      </PanelSection>

      <PanelSection title="Connection" id="connection-heading">
        <p className="text-sm text-text" data-testid="connection-mode">
          {state.local ? "Hosted and local-only servers" : "Hosted endpoints only"}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-text-subtle">
          {state.local
            ? "Local-only servers can be recommended, but our gateway won't run them: you'd run them yourself."
            : "Our gateway connects to hosted endpoints and never runs packages, so local-only servers are excluded."}
        </p>
        <Link
          href={builderHref(state, { local: !state.local })}
          scroll={false}
          className="mt-2 inline-block text-xs text-accent-text underline-offset-4 hover:underline"
        >
          {state.local ? "Show hosted endpoints only" : "Include local-only servers"}
        </Link>
      </PanelSection>
    </div>
  );
}
