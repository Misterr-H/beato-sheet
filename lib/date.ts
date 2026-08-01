// Small date-only (YYYY-MM-DD) helpers. All arithmetic is done in UTC on the
// date parts so it never drifts across DST, and "today" is resolved in the sheet
// timezone so it matches the follow-up color logic.
//
// Sheet cells often arrive as:
//   - ISO / Date.toISOString() from Apps Script Date cells
//   - YYYY-MM-DD strings written by the app
//   - DD/MM/YYYY text (common in India-locale sheets)
//   - free text ("Done", "14th July", "connect") which we treat as non-dates

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})/;
// DD/MM/YYYY or DD-MM-YYYY (day first — India / most of EU)
const DMY_RE = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/;

/** True when `ymd` is a real calendar date as YYYY-MM-DD. */
export function isYMD(s: string): boolean {
  if (!YMD_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  );
}

/**
 * Parse a cell value into YYYY-MM-DD, or null when blank / not a date.
 * Never throws (invalid Dates, free text, etc. → null).
 */
export function parseToYMD(value: unknown, tz?: string): string | null {
  if (value === null || value === undefined) return null;

  // Numbers: treat as epoch-ms only when large enough to be a real timestamp
  // (sheet serials like 45889 are NOT useful as JS epoch ms).
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) < 1e11) return null;
    const d = new Date(value);
    if (isNaN(d.getTime())) return null;
    return formatInTz(d, tz);
  }

  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    return formatInTz(value, tz);
  }

  const s = String(value).trim();
  if (!s) return null;

  // Already YYYY-MM-DD (optionally with time suffix)
  const ymd = s.match(YMD_RE);
  if (ymd) {
    const out = `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
    return isYMD(out) ? out : null;
  }

  // DD/MM/YYYY (prefer day-first over ambiguous US parse)
  const dmy = s.match(DMY_RE);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    // If day > 12 it's unambiguously DMY. If both ≤ 12, still prefer DMY
    // because these sheets are India-locale.
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const out = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return isYMD(out) ? out : null;
    }
    return null;
  }

  // Last resort: Date.parse (ISO with time, RFC strings, etc.)
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return formatInTz(d, tz);
}

function formatInTz(d: Date, tz?: string): string | null {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    // Invalid timezone or time value — never bubble up to the UI.
    try {
      return d.toISOString().slice(0, 10);
    } catch {
      return null;
    }
  }
}

/** Today's calendar date in `tz` as YYYY-MM-DD. */
export function todayYMD(tz?: string, now: Date = new Date()): string {
  return formatInTz(now, tz) || now.toISOString().slice(0, 10);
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
 * Blank / unparseable → "" (never throws; safe for <input type="date">).
 */
export function fmtDate(value: unknown, tz?: string): string {
  return parseToYMD(value, tz) || "";
}
