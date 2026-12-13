"use client";

type TooltipRender<T> = (datum: T) => { value: string; label: string; detail?: (string | null)[]; color?: string };

/**
 * Tooltip body: value leads, label follows, line-key for series identity.
 * Content is rendered as React text nodes (never innerHTML): labels are untrusted.
 */
export function ChartTooltip<T>({
  active,
  payload,
  render,
}: {
  active?: boolean;
  payload?: { payload: T }[];
  render: TooltipRender<T>;
}) {
  const datum = active ? payload?.[0]?.payload : undefined;
  if (!datum) return null;
  const { value, label, detail, color } = render(datum);
  return (
    <div className="rounded-md border border-border bg-surface-2 px-3 py-2 text-xs shadow-md">
      <p className="font-mono text-sm font-semibold text-text">{value}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-text-muted">
        {color && <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: color }} />}
        {label}
      </p>
      {detail?.filter(Boolean).map((line) => (
        <p key={line} className="mt-0.5 text-text-subtle">
          {line}
        </p>
      ))}
    </div>
  );
}
