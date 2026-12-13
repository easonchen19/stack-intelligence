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
  | "gateway";

export type Milestone = "public_research" | "functional_mvp";

export interface Feature {
  id: FeatureId;
  label: string;
  href: string;
  availability: Availability;
  nav: "primary" | "secondary" | "none";
  milestone: Milestone;
}

export const FEATURES: readonly Feature[] = [
  { id: "home", label: "Home", href: "/", availability: "live", nav: "none", milestone: "public_research" },
  { id: "explore", label: "Explore", href: "/explore", availability: "planned", nav: "primary", milestone: "public_research" },
  { id: "benchmarks", label: "Benchmarks", href: "/benchmarks", availability: "planned", nav: "primary", milestone: "public_research" },
  { id: "builder", label: "Stack Builder", href: "/builder", availability: "planned", nav: "primary", milestone: "public_research" },
  { id: "research", label: "Research", href: "/research", availability: "planned", nav: "primary", milestone: "public_research" },
  { id: "publishers", label: "For Publishers", href: "/publishers", availability: "planned", nav: "primary", milestone: "public_research" },
  { id: "methodology", label: "Methodology", href: "/methodology", availability: "planned", nav: "none", milestone: "public_research" },
  { id: "docs", label: "Documentation", href: "/docs", availability: "planned", nav: "secondary", milestone: "public_research" },
  { id: "early_access", label: "Get early access", href: "/early-access", availability: "planned", nav: "secondary", milestone: "public_research" },
  { id: "signin", label: "Sign in", href: "/sign-in", availability: "planned", nav: "secondary", milestone: "functional_mvp" },
  { id: "workspace", label: "Workspace", href: "/workspace", availability: "planned", nav: "none", milestone: "functional_mvp" },
  { id: "gateway", label: "Connect", href: "/connect", availability: "planned", nav: "none", milestone: "functional_mvp" },
];

export function getFeature(id: FeatureId): Feature {
  const feature = FEATURES.find((f) => f.id === id);
  if (!feature) throw new Error(`Unknown feature: ${id}`);
  return feature;
}

export function isLive(id: FeatureId): boolean {
  return getFeature(id).availability === "live";
}

/** Navigation items that may be rendered: live features only. */
export function navItems(slot: "primary" | "secondary"): Feature[] {
  return FEATURES.filter((f) => f.nav === slot && f.availability === "live");
}
