"use client";

import { useState } from "react";
import { DietDot } from "./DietDot";

type Notify = (type: "success" | "error" | "info", msg: string) => void;

type Props = {
  /** Whether first counselling is marked done. */
  done: boolean;
  disabled?: boolean;
  /** Persist the new state (true = done, false = not done). Throws on failure. */
  onMark: (done: boolean) => Promise<void>;
  notify: Notify;
};

/** Red/green indicator that doubles as the "mark first counselling done" button.
 *  Click to mark done; click again (with confirm) to undo. */
export function CounselCell({ done, disabled, onMark, notify }: Props) {
  const [saving, setSaving] = useState(false);

  async function toggle() {
    const target = !done;
    if (done && !window.confirm("Mark first counselling as NOT done?")) return;
    setSaving(true);
    try {
      await onMark(target);
      notify("success", target ? "First counselling marked done" : "First counselling reset");
    } catch (e) {
      notify("error", `Failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled || saving}
      title={done ? "Done — click to undo" : "Click to mark first counselling done"}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium disabled:opacity-50 ${
        done
          ? "border-green-300 bg-green-50 text-green-700 hover:bg-green-100"
          : "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
      }`}
    >
      <DietDot color={done ? "green" : "red"} />
      {saving ? "…" : done ? "Done" : "Mark done"}
    </button>
  );
}

export default CounselCell;
