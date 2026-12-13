import type { ReactNode } from "react";

/** Definition list for provenance facts: source, dates, versions, hashes. */
export function ProvenanceList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-text-subtle">{item.label}</dt>
          <dd className="min-w-0 break-words text-text">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SidePanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-lg border border-border bg-surface p-5">
      <h2 className="eyebrow mb-4 text-text-muted">{title}</h2>
      {children}
    </section>
  );
}
