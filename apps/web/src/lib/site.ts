/** Static site identity. Brand: Optivio (optivio.dev); "Stack Intelligence" was the working name. */
export const site = {
  name: "Optivio",
  shortName: "Optivio",
  tagline: "Independent intelligence for AI agents",
  description:
    "Discover, compare, and compose AI tool stacks using real execution evidence. Connect the right capabilities through one interface.",
  /** Who runs the site, as the owner asked it to be stated. Not a legal entity name. */
  operator: { name: "Jaguar AI", url: "https://www.jaguarai.ai" },
} as const;

/**
 * Public contact address, from NEXT_PUBLIC_CONTACT_EMAIL. Unset until the
 * owner provides one: pages then say how to reach us instead (forms), and the
 * PUBLIC_RESEARCH_READY gate requires it before launch.
 */
export function contactEmail(env: Record<string, string | undefined> = process.env): string | null {
  const v = env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}

/**
 * Absolute base URL for canonical links and social images.
 * NEXT_PUBLIC_SITE_URL (the real domain, once there is one) wins; on Vercel
 * the project's production URL is used; locally, localhost.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): URL {
  if (env.NEXT_PUBLIC_SITE_URL) return new URL(env.NEXT_PUBLIC_SITE_URL);
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return new URL(`https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  return new URL("http://localhost:3000");
}

/**
 * Whether search engines may index the site. Off unless SI_ALLOW_INDEXING=1,
 * which is set on the production environment only, at public launch. Until
 * then robots.txt disallows everything and every page carries noindex.
 */
export function indexingAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.SI_ALLOW_INDEXING === "1";
}
