"use client";

import { useEffect, useState } from "react";
import type { Row } from "@/lib/types";
import type { DietColor } from "@/lib/followupStatus";
import { addDaysYMD, daysBetweenYMD, fmtDate, todayYMD } from "@/lib/date";
import { DietDot } from "./DietDot";

type Props = {
  /** The member being scheduled, or null when the modal is closed. */
  member: Row | null;
  nameKey: string;
  /** The "next X date" column shown as current and used for the preview. */
  currentKey: string;
  tz?: string;
  defaultGapDays: number;
  title: string;
  nextLabel: string;
  currentLabel: string;
  /** Optional inclusive lower bound (YYYY-MM-DD) for the chosen date. */
  minDate?: string;
  colorOf: (ymd: string | null | undefined, tz?: string) => DietColor;
  describe: (ymd: string | null | undefined, tz?: string) => string;
  onClose: () => void;
  /** Perform the network call; resolve true on success (modal then closes). */
  onSubmit: (rowNum: number, nextDate: string) => Promise<boolean>;
};

export function ScheduleModal({
  member,
  nameKey,
  currentKey,
  tz,
  defaultGapDays,
  title,
  nextLabel,
  currentLabel,
  minDate,
  colorOf,
  describe,
  onClose,
  onSubmit,
}: Props) {
  const [today, setToday] = useState("");
  const [days, setDays] = useState<number>(defaultGapDays);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Reset the form each time a new member opens the modal.
  useEffect(() => {
    if (!member) return;
    const t = todayYMD(tz);
    setToday(t);
    setDays(defaultGapDays);
    setDate(addDaysYMD(t, defaultGapDays));
    setBusy(false);
    setErr(null);
  }, [member, defaultGapDays, tz]);

  // Close on Escape (unless a request is in flight).
  useEffect(() => {
    if (!member) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [member, busy, onClose]);

  if (!member) return null;

  const rowNum = Number(member._row);
  const validRow = Number.isFinite(rowNum);
  const name = String(member[nameKey] ?? "this member");
  const current = member[currentKey];

  // Keep the number input and the date picker in sync.
  function onDaysChange(v: string) {
    const n = Math.trunc(Number(v));
    const safe = Number.isFinite(n) ? n : 0;
    setDays(safe);
    setDate(addDaysYMD(today, safe));
    setErr(null);
  }
  function onDateChange(v: string) {
    setDate(v);
    if (v) setDays(daysBetweenYMD(today, v));
    setErr(null);
  }

  async function confirm() {
    if (!date || !validRow) return;
    if (minDate && date < minDate) {
      setErr(`Date must be on or after ${minDate}`);
      return;
    }
    setBusy(true);
    const ok = await onSubmit(rowNum, date);
    if (ok) onClose();
    else setBusy(false);
  }

  const previewColor = colorOf(date, tz);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={() => !busy && onClose()} />
      <div className="relative z-10 w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        <p className="mt-1 text-sm text-gray-600">
          <span className="font-medium text-gray-800">{name}</span>
        </p>

        <div className="mt-3 flex items-center gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
          <DietDot color={colorOf(current == null ? null : String(current), tz)} />
          <span>
            {currentLabel}:{" "}
            <span className="font-medium text-gray-900">{fmtDate(current, tz) || "—"}</span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Days from today</span>
            <input
              type="number"
              inputMode="numeric"
              value={Number.isNaN(days) ? "" : days}
              onChange={(e) => onDaysChange(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">{nextLabel}</span>
            <input
              type="date"
              value={date}
              min={minDate || undefined}
              onChange={(e) => onDateChange(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
          <span>Resulting date:</span>
          <span className="font-semibold text-gray-900">{date || "—"}</span>
          <DietDot color={previewColor} title={describe(date, tz)} />
          <span className="text-xs text-gray-500">{describe(date, tz)}</span>
        </div>

        {err && (
          <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{err}</p>
        )}

        {!validRow && (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700">
            This row has no sheet row number (_row), so it can’t be updated.
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => !busy && onClose()}
            disabled={busy}
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy || !date || !validRow}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Saving…" : "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ScheduleModal;
