"use client";

import { useEffect, useState } from "react";
import { fmtDate, isYMD } from "@/lib/date";

type Notify = (type: "success" | "error" | "info", msg: string) => void;

type Props = {
  /** Raw cell value (ISO string, "YYYY-MM-DD", or blank). */
  value: unknown;
  tz?: string;
  /** Inclusive lower bound (YYYY-MM-DD) — the picker can't go earlier. */
  min?: string;
  /** Inclusive upper bound (YYYY-MM-DD) — the picker can't go later. */
  max?: string;
  disabled?: boolean;
  /** Human label used in toasts, e.g. "Next follow-up". */
  label?: string;
  onSave: (ymd: string) => Promise<void>;
  notify: Notify;
};

/** Inline date picker for a table cell. Tapping opens the native date picker;
 *  the choice is validated against min/max, then persisted via onSave. */
export function DateCell({ value, tz, min, max, disabled, label, onSave, notify }: Props) {
  // Only pass real YYYY-MM-DD into <input type="date"> — free-text / bad cells → "".
  const raw = fmtDate(value, tz);
  const ymd = isYMD(raw) ? raw : "";
  const [local, setLocal] = useState(ymd);
  const [saving, setSaving] = useState(false);

  // Re-sync when the underlying value changes (e.g. after a successful save).
  useEffect(() => {
    setLocal(ymd);
  }, [ymd]);

  const what = label ? `${label} ` : "";

  async function commit(next: string) {
    if (!next || next === ymd) {
      setLocal(ymd);
      return;
    }
    if (min && next < min) {
      notify("error", `${what}must be on or after ${min}`);
      setLocal(ymd);
      return;
    }
    if (max && next > max) {
      notify("error", `${what}must be on or before ${max}`);
      setLocal(ymd);
      return;
    }
    setLocal(next); // optimistic
    setSaving(true);
    try {
      await onSave(next);
      notify("success", `${what}set to ${next}`);
    } catch (e) {
      setLocal(ymd); // revert
      notify("error", `Save failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <input
        type="date"
        value={local}
        min={min || undefined}
        max={max || undefined}
        disabled={disabled || saving}
        onChange={(e) => commit(e.target.value)}
        title={label}
        className="w-[9.5rem] rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm text-gray-800 hover:border-gray-300 focus:border-blue-500 focus:outline-none disabled:opacity-50"
      />
      {saving && (
        <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
      )}
    </span>
  );
}

export default DateCell;
