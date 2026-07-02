// Small date-only (YYYY-MM-DD) helpers. All arithmetic is done in UTC on the
// date parts so it never drifts across DST, and "today" is resolved in the sheet
// timezone so it matches the follow-up color logic.

/** Today's calendar date in `tz` as YYYY-MM-DD. */
export function todayYMD(tz?: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Add `days` to a YYYY-MM-DD string, returning YYYY-MM-DD. */
export function addDaysYMD(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + (Number.isFinite(days) ? days : 0));
  return dt.toISOString().slice(0, 10);
}

/** Whole days from YYYY-MM-DD `a` to `b` (b - a). */
export function daysBetweenYMD(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  const ma = Date.UTC(ay || 1970, (am || 1) - 1, ad || 1);
  const mb = Date.UTC(by || 1970, (bm || 1) - 1, bd || 1);
  return Math.round((mb - ma) / 86_400_000);
}

/**
 * Format an arbitrary cell value as YYYY-MM-DD in `tz`.
 * Blank -> "", unparseable -> the original string (never throws).
 */
export function fmtDate(value: unknown, tz?: string): string {
  if (value === null || value === undefined) return "";
  const s = String(value).trim();
  if (!s) return "";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
