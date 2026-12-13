import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function Announcement({ children, href, cta }: { children: React.ReactNode; href: string; cta: string }) {
  return (
    <div className="border-b border-accent-text/15 bg-accent-soft">
      <p className="container-page py-2.5 text-center text-sm text-text">
        {children}{" "}
        <Link
          href={href}
          className="inline-flex items-center gap-1 font-medium text-accent-text underline-offset-4 hover:underline"
        >
          {cta} <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </p>
    </div>
  );
}
