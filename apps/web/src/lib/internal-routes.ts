/**
 * Internal QA routes (/dev/*) are available in development, or when
 * SI_INTERNAL_ROUTES=1 is set (CI browser tests, preview deployments).
 * They are never linked from the product and are marked noindex.
 */
export function internalRoutesEnabled(env: { NODE_ENV?: string; SI_INTERNAL_ROUTES?: string }): boolean {
  return env.NODE_ENV === "development" || env.SI_INTERNAL_ROUTES === "1";
}
