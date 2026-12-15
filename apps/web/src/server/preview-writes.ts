/**
 * Preview deployments use the production database unless the owner gives
 * previews their own database branch (see docs/OPERATIONS.md) and sets
 * SI_PREVIEW_DB_ISOLATED=1. Until then, a preview must not store visitor
 * content there: test sign-ups, inquiries, saved stacks and funnel events
 * would mix with real ones. Reads (catalog, builder) are unaffected.
 */
export function previewWritesBlocked(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "preview" && env.SI_PREVIEW_DB_ISOLATED !== "1";
}

export const PREVIEW_WRITES_MESSAGE =
  "Preview deployments don't store submissions, so tests never reach the production database. Nothing was saved.";
