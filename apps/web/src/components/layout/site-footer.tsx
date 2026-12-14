import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { footerGroups } from "@/lib/features";
import { site } from "@/lib/site";

export function SiteFooter() {
  const groups = footerGroups();
  return (
    <footer className="mt-auto border-t border-border bg-canvas-2">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-text-muted">{site.description}</p>
        </div>
        {groups.map((group) => (
          <nav key={group.group} aria-label={group.label}>
            <h2 className="eyebrow text-text-subtle">{group.label}</h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              {group.items.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-sm text-text-muted hover:text-text">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-text-subtle sm:flex-row sm:justify-between">
          <p>Independent research. Rankings and recommendations are never sold.</p>
          <p>
            {site.name} is operated by{" "}
            <a href={site.operator.url} className="underline underline-offset-2 hover:text-text" rel="noopener">
              {site.operator.name}
            </a>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
