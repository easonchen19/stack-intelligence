import type { DataClass } from "@stack-intel/contracts";
import type { ReactNode } from "react";
import { DataClassBadge } from "@/components/evidence/data-class-badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { cn } from "@/lib/cn";

export type ChartTable = {
  columns: { label: string; numeric?: boolean }[];
  rows: (string | number)[][];
};

type ChartFrameProps = {
  title: string;
  /** What is plotted and in which unit, e.g. "Task success rate, % of runs". */
  subtitle: string;
  dataClass: DataClass;
  /** Every chart has a table-view twin: the accessible, colour-free equivalent. */
  table: ChartTable;
  legend?: ReactNode;
  footnote?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function ChartFrame({
  title,
  subtitle,
  dataClass,
  table,
  legend,
  footnote,
  children,
  className,
}: ChartFrameProps) {
  return (
    <figure className={cn("@container flex flex-col rounded-lg border border-border bg-surface", className)}>
      <div className="flex flex-col items-start gap-3 p-5 pb-0 @2xl:flex-row @2xl:justify-between [&>span]:shrink-0">
        <div>
          <h3 className="text-base font-semibold tracking-tight">{title}</h3>
          <p className="mt-1 text-sm text-text-muted">{subtitle}</p>
        </div>
        <DataClassBadge dataClass={dataClass} />
      </div>
      {legend && <div className="px-5 pt-4">{legend}</div>}
      <div className="px-3 pb-2 pt-4 sm:px-5">{children}</div>
      <figcaption className="flex flex-col gap-3 border-t border-border px-5 py-3">
        {footnote && <div className="text-xs leading-relaxed text-text-subtle">{footnote}</div>}
        <details className="group">
          <summary className="cursor-pointer select-none text-xs font-medium text-text-muted hover:text-text">
            View data table
          </summary>
          <div className="mt-3">
            <Table caption={`${title}: data table`}>
              <THead>
                <tr>
                  {table.columns.map((c) => (
                    <TH key={c.label} numeric={c.numeric}>
                      {c.label}
                    </TH>
                  ))}
                </tr>
              </THead>
              <TBody>
                {table.rows.map((row, i) => (
                  <TR key={i}>
                    {row.map((cell, j) => (
                      <TD key={j} numeric={table.columns[j]?.numeric}>
                        {cell}
                      </TD>
                    ))}
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </details>
      </figcaption>
    </figure>
  );
}

/** Legend mirrors the mark: square swatch for bars/areas/dots. Text uses text tokens. */
export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: item.color }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
