import Link from "next/link";
import { Suspense } from "react";
import { cn } from "@/lib/cn";
import { ActiveNavList } from "./active-nav-list";

export type NavItem = { label: string; href: string };

export function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  const path = href.split("#")[0] ?? href;
  return path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
}

/** Presentational list. `pathname` null means "not known yet": no link is marked current. */
export function NavList({
  items,
  pathname,
  className,
}: {
  items: NavItem[];
  pathname: string | null;
  className?: string;
}) {
  return (
    <ul className={cn("flex items-center gap-1", className)}>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href + item.label}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center whitespace-nowrap rounded-md px-3 text-sm transition-colors",
                active ? "text-text" : "text-text-muted hover:text-text",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Header links. The links themselves are part of the static shell; only the
 * "current page" state depends on the URL, which dynamic routes don't know
 * while prerendering (Cache Components). So the URL read sits behind Suspense,
 * with the same links, none marked current, as the fallback.
 */
export function NavLinks({ items, className }: { items: NavItem[]; className?: string }) {
  return (
    <Suspense fallback={<NavList items={items} pathname={null} className={className} />}>
      <ActiveNavList items={items} className={className} />
    </Suspense>
  );
}
