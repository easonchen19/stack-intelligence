const STEPS = [
  { label: "Task", detail: "Versioned prompt, success criteria and rubric" },
  { label: "Agent", detail: "Pinned model version, fixed prompt, token and tool-call budget" },
  { label: "Tools", detail: "Only the stack under test is presented to the model" },
  { label: "Evaluation", detail: "Deterministic checks where possible; calibrated rubric otherwise" },
  { label: "Publication", detail: "Results with sample sizes, failures, exclusions and limitations" },
];

/** Schematic of a single Stack Lab run. Describes our method; contains no measurements. */
export function RunAnatomy() {
  return (
    <ol className="relative flex flex-col gap-0">
      {STEPS.map((step, i) => (
        <li key={step.label} className="relative grid grid-cols-[2rem_1fr] gap-4 pb-6 last:pb-0">
          {i < STEPS.length - 1 && (
            <span aria-hidden className="absolute left-4 top-8 bottom-0 w-px -translate-x-1/2 bg-border" />
          )}
          <span className="flex size-8 items-center justify-center rounded-md border border-border bg-surface font-mono text-xs text-accent-text">
            {String(i + 1).padStart(2, "0")}
          </span>
          <div className="pt-1">
            <p className="text-sm font-medium text-text">{step.label}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-text-muted">{step.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
