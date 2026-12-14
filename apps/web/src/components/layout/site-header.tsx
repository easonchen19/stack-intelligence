import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { getFeature, navItems } from "@/lib/features";
import { cn } from "@/lib/cn";
import { site } from "@/lib/site";
import { MobileNav } from "./mobile-nav";
import { NavLinks, type NavItem } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

type SiteHeaderProps = {
  /** Overrides for previews. By default, items come from the feature registry (live only). */
  primary?: NavItem[];
  secondary?: NavItem[];
  cta?: NavItem | null;
  sticky?: boolean;
};

function registryDefaults() {
  const toItem = (f: { label: string; href: string }) => ({ label: f.label, href: f.href });
  const secondary = navItems("secondary").filter((f) => f.id !== "early_access");
  const earlyAccess = getFeature("early_access");
  return {
    primary: navItems("primary").map(toItem),
    secondary: secondary.map(toItem),
    cta: earlyAccess.availability === "live" ? toItem(earlyAccess) : null,
  };
}

export function SiteHeader({ primary, secondary, cta, sticky = true }: SiteHeaderProps) {
  const defaults = registryDefaults();
  const p = primary ?? defaults.primary;
  const s = secondary ?? defaults.secondary;
  const c = cta === undefined ? defaults.cta : cta;
  const hasMenu = p.length + s.length > 0 || c !== null;

  return (
    // Container queries (not viewport breakpoints) so the header adapts to the
    // width it is actually given, e.g. inside previews or narrower layouts.
    <header className={cn("@container z-40 border-b border-border bg-canvas", sticky && "sticky top-0")}>
      <div className="container-page flex h-14 items-center gap-6">
        <Link href="/" className="-mx-1 shrink-0 rounded-sm px-1" aria-label={`${site.name} home`}>
          <Logo />
        </Link>
        {p.length > 0 && (
          <nav aria-label="Primary" className="hidden @5xl:block">
            <NavLinks items={p} />
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {s.length > 0 && (
            <nav aria-label="Secondary" className="hidden @6xl:block">
              <NavLinks items={s} />
            </nav>
          )}
          {c && (
            <Link href={c.href} className={buttonStyles({ size: "sm", className: "hidden @md:inline-flex" })}>
              {c.label}
            </Link>
          )}
          <ThemeToggle />
          {hasMenu && <MobileNav primary={p} secondary={s} cta={c ?? undefined} />}
        </div>
      </div>
    </header>
  );
}
