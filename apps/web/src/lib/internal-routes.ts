/**
 * Internal QA routes (/dev/*) are available:
 * - in local development,
 * - on Vercel *preview* deployments (protected by Vercel Authentication),
 * - or when SI_INTERNAL_ROUTES=1 is set explicitly (CI browser tests).
 * They are never available on production deployments unless explicitly
 * enabled, are never linked from the product, and are marked noindex.
 */
export function internalRoutesEnabled(env: {
  NODE_ENV?: string;
  SI_INTERNAL_ROUTES?: string;
  VERCEL_ENV?: string;
}): boolean {
  return env.NODE_ENV === "development" || env.SI_INTERNAL_ROUTES === "1" || env.VERCEL_ENV === "preview";
}
