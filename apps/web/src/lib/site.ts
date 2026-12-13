/** Static site identity. "Stack Intelligence" is a working brand name. */
export const site = {
  name: "Stack Intelligence",
  shortName: "Stack Intelligence",
  tagline: "Independent intelligence for AI agents",
  description:
    "Discover, compare, and compose AI tool stacks using real execution evidence. Connect the right capabilities through one interface.",
} as const;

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
