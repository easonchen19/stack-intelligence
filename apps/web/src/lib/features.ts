import type { Availability } from "@stack-intel/contracts";

/**
 * Single source of truth for which product surfaces exist and whether they work.
 *
 * Rules (see AGENTS.md):
 * - Navigation and CTAs render only `live` features.
 * - A feature becomes `live` only when it works end to end, and the change is
 *   recorded in docs/RELEASE_CHECKLIST.md in the same commit.
 */
export type FeatureId =
  | "home"
  | "explore"
  | "benchmarks"
  | "builder"
  | "research"
  | "publishers"
  | "methodology"
  | "docs"
  | "early_access"
  | "signin"
  | "workspace"
  | "gateway"
  | "privacy";

export type Milestone = "public_research" | "functional_mvp";
export type FooterGroup = "product" | "research" | "company";

export interface Feature {
  id: FeatureId;
  label: string;
  href: string;
  availability: Availability;
  nav: "primary" | "secondary" | "none";
  footer?: FooterGroup;
  milestone: Milestone;
}

export const FEATURES: readonly Feature[] = [
  { id: "home", label: "Home", href: "/", availability: "live", nav: "none", milestone: "public_research" },
  {
    id: "explore",
    label: "Explore",
    href: "/explore",
    availability: "planned",
    nav: "primary",
    footer: "product",
    milestone: "public_research",
  },
  {
    id: "benchmarks",
    label: "Benchmarks",
    href: "/benchmarks",
    availability: "planned",
    nav: "primary",
    footer: "product",
    milestone: "public_research",
  },
  {
    id: "builder",
    label: "Stack Builder",
    href: "/builder",
    availability: "planned",
    nav: "primary",
    footer: "product",
    milestone: "public_research",
  },
  {
    id: "research",
    label: "Research",
    href: "/research",
    availability: "planned",
    nav: "primary",
    footer: "research",
    milestone: "public_research",
  },
  {
    id: "publishers",
    label: "For Publishers",
    href: "/publishers",
    availability: "planned",
    nav: "primary",
    footer: "company",
    milestone: "public_research",
  },
  {
    id: "methodology",
    label: "Methodology",
    href: "/methodology",
    availability: "planned",
    nav: "none",
    footer: "research",
    milestone: "public_research",
  },
  {
    id: "docs",
    label: "Documentation",
    href: "/docs",
    availability: "planned",
    nav: "secondary",
    footer: "research",
    milestone: "public_research",
  },
  {
    id: "early_access",
    label: "Get early access",
    href: "/early-access",
    availability: "planned",
    nav: "secondary",
    milestone: "public_research",
  },
  {
    id: "signin",
    label: "Sign in",
    href: "/sign-in",
    availability: "planned",
    nav: "secondary",
    milestone: "functional_mvp",
  },
  {
    id: "workspace",
    label: "Workspace",
    href: "/workspace",
    availability: "planned",
    nav: "none",
    milestone: "functional_mvp",
  },
  {
    id: "gateway",
    label: "Connect",
    href: "/connect",
    availability: "planned",
    nav: "none",
    footer: "product",
    milestone: "functional_mvp",
  },
  {
    id: "privacy",
    label: "Privacy",
    href: "/privacy",
    availability: "planned",
    nav: "none",
    footer: "company",
    milestone: "public_research",
  },
];

export function getFeature(id: FeatureId): Feature {
  const feature = FEATURES.find((f) => f.id === id);
  if (!feature) throw new Error(`Unknown feature: ${id}`);
  return feature;
}

export function isLive(id: FeatureId): boolean {
  return getFeature(id).availability === "live";
}

/** Footer link groups, live features only. Empty groups are omitted. */
export function footerGroups(): { group: FooterGroup; label: string; items: Feature[] }[] {
  const labels: Record<FooterGroup, string> = { product: "Product", research: "Research", company: "Company" };
  return (Object.keys(labels) as FooterGroup[])
    .map((group) => ({
      group,
      label: labels[group],
      items: FEATURES.filter((f) => f.footer === group && f.availability === "live"),
    }))
    .filter((g) => g.items.length > 0);
}

/** Navigation items that may be rendered: live features only. */
export function navItems(slot: "primary" | "secondary"): Feature[] {
  return FEATURES.filter((f) => f.nav === slot && f.availability === "live");
}
