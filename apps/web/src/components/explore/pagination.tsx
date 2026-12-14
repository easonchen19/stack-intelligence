import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { formatInt } from "@/lib/format";

export function Pagination({
  page,
  pageSize,
  total,
  hrefFor,
  maxPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefFor: (page: number) => string;
  maxPage: number;
}) {
  const pages = Math.min(Math.max(1, Math.ceil(total / pageSize)), maxPage);
  if (pages <= 1) return null;
  const prev = page > 1 ? hrefFor(page - 1) : null;
  const next = page < pages ? hrefFor(page + 1) : null;
  // The first and last pages keep a hidden placeholder so the layout stays put.
  const disabled = "invisible";
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 pt-6">
      {prev ? (
        <Link href={prev} rel="prev" className={buttonStyles({ variant: "secondary", size: "sm" })}>
          <ChevronLeft aria-hidden /> Previous
        </Link>
      ) : (
        <span aria-hidden className={`${buttonStyles({ variant: "secondary", size: "sm" })} ${disabled}`}>
          <ChevronLeft /> Previous
        </span>
      )}
      <span className="font-mono text-xs text-text-subtle tabular">
        Page {formatInt(page)} of {formatInt(pages)}
      </span>
      {next ? (
        <Link href={next} rel="next" className={buttonStyles({ variant: "secondary", size: "sm" })}>
          Next <ChevronRight aria-hidden />
        </Link>
      ) : (
        <span aria-hidden className={`${buttonStyles({ variant: "secondary", size: "sm" })} ${disabled}`}>
          Next <ChevronRight />
        </span>
      )}
    </nav>
  );
}
