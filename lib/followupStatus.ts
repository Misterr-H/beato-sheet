// Color-code the "Diet" dot from a member's next follow-up date.
// All comparisons are date-only in the sheet timezone, so the color only changes
// when the *calendar day* changes — not on an hourly boundary.

import { parseToYMD, todayYMD, daysBetweenYMD } from "./date";

export type DietColor = "green" | "yellow" | "red" | "black" | "none";

/** Whole days between today and the follow-up date (negative = overdue). null if no/invalid date. */
export function diffInDays(
  nextFollowup: string | null | undefined,
  tz?: string,
  now: Date = new Date(),
): number | null {
  if (nextFollowup == null || nextFollowup === "") return null;
  const f = parseToYMD(nextFollowup, tz);
  if (!f) return null;
  const today = todayYMD(tz, now);
  return daysBetweenYMD(today, f);
}

export function getDietColor(
  nextFollowup: string | null | undefined,
  tz?: string,
  now: Date = new Date(),
): DietColor {
  const diff = diffInDays(nextFollowup, tz, now);
  if (diff === null) return "none";
  if (diff >= 1) return "green"; // sufficient days left before next follow-up
  if (diff === 0) return "yellow"; // today IS the follow-up date
  if (diff === -1) return "red"; // passed by exactly 1 day
  return "black"; // passed by more than 1 day
}

/** Human tooltip: "Follow-up in 3 days" / "Follow-up today" / "Overdue by 1 day". */
export function describeFollowup(
  nextFollowup: string | null | undefined,
  tz?: string,
  now: Date = new Date(),
): string {
  const diff = diffInDays(nextFollowup, tz, now);
  if (diff === null) return "No follow-up date";
  if (diff === 0) return "Follow-up today";
  if (diff > 0) return `Follow-up in ${diff} day${diff === 1 ? "" : "s"}`;
  const over = -diff;
  return `Overdue by ${over} day${over === 1 ? "" : "s"}`;
}

/**
 * Color for a doctor-consultation date. Different thresholds from follow-ups:
 *   more than 3 days away  -> green
 *   within 3 days (1..3)   -> yellow
 *   on the date (today)    -> red
 *   after the date (overdue) -> black
 */
export function getConsultColor(
  nextConsult: string | null | undefined,
  tz?: string,
  now: Date = new Date(),
): DietColor {
  const diff = diffInDays(nextConsult, tz, now);
  if (diff === null) return "none";
  if (diff >= 4) return "green"; // more than 3 days away
  if (diff >= 1) return "yellow"; // within 3 days
  if (diff === 0) return "red"; // on the date
  return "black"; // after the date
}

/** Human tooltip for a consultation date. */
export function describeConsult(
  nextConsult: string | null | undefined,
  tz?: string,
  now: Date = new Date(),
): string {
  const diff = diffInDays(nextConsult, tz, now);
  if (diff === null) return "No consultation date";
  if (diff === 0) return "Consultation today";
  if (diff > 0) return `Consultation in ${diff} day${diff === 1 ? "" : "s"}`;
  const over = -diff;
  return `Consultation overdue by ${over} day${over === 1 ? "" : "s"}`;
}

/** Sort order for "sort by urgency": black → red → yellow → green → none. */
export function urgencyRank(color: DietColor): number {
  const order: Record<DietColor, number> = {
    black: 0,
    red: 1,
    yellow: 2,
    green: 3,
    none: 4,
  };
  return order[color];
}
