/** Deterministic formatting helpers (no current-time reads; safe for prerendering). */
export const formatInt = (n: number) => n.toLocaleString("en-US");

export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(iso),
  );
}
