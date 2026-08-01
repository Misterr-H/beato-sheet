"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Meta, Row, ToastState } from "@/lib/types";
import {
  describeConsult,
  describeFollowup,
  getConsultColor,
  getDietColor,
  urgencyRank,
} from "@/lib/followupStatus";
import { fmtDate, todayYMD } from "@/lib/date";
import { DietDot } from "@/components/DietDot";
import { DateCell } from "@/components/DateCell";
import { CounselCell } from "@/components/CounselCell";
import { Legend } from "@/components/Legend";
import { Toast } from "@/components/Toast";
import { ScheduleModal } from "@/components/ScheduleModal";

const FALLBACK_TZ = "Asia/Kolkata";
const FALLBACK_GAP = 6;
const FALLBACK_CONSULT_GAP = 30;

type Filter = "all" | "pending";

// A column in the scrollable middle section of the table.
type MiddleCol =
  | { t: "docdot" }
  | { t: "counsel" }
  | { t: "date"; key: string; role: "nextConsult" | "prevFollowup" | "prevConsult"; label: string }
  | { t: "text"; key: string; label: string };

// ---- defensive normalisers for the Apps Script response shape ----
function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

// Normalize a header for tolerant matching ("Contact No." ~ "contact no" ~ "ContactNo").
function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** A cell value as a non-empty string, or null when blank. */
function dateStr(v: unknown): string | null {
  return v == null || v === "" ? null : String(v);
}

function normalizeMeta(raw: unknown): Meta {
  const d = asRecord(raw);
  const m = asRecord(d.meta ?? d.data ?? d);
  const pick = (k: string) => m[k] ?? d[k];
  return {
    // backend uses `sheetName` for the active sheet.
    sheet: (pick("sheet") ?? pick("sheetName")) as string | undefined,
    sheets: pick("sheets") as string[] | undefined,
    headers: pick("headers") as string[] | undefined,
    timezone: pick("timezone") as string | undefined,
    followupColumn: pick("followupColumn") as string | undefined,
    lastDoneColumn: pick("lastDoneColumn") as string | undefined,
    defaultGapDays: pick("defaultGapDays") as number | undefined,
    consultColumn: pick("consultColumn") as string | undefined,
    consultLastDoneColumn: pick("consultLastDoneColumn") as string | undefined,
    consultGapDays: pick("consultGapDays") as number | undefined,
    counselColumn: pick("counselColumn") as string | undefined,
    idColumn: pick("idColumn") as string | undefined,
    nameColumn: pick("nameColumn") as string | undefined,
  };
}

function normalizeRows(raw: unknown): Row[] {
  if (Array.isArray(raw)) return raw as Row[];
  const d = asRecord(raw);
  // backend shape is { ok, data: { headers, rows: [...] } }; also tolerate
  // { rows: [...] }, { data: [...] }, or a bare array.
  const container = d.data ?? d;
  if (Array.isArray(container)) return container as Row[];
  const c = asRecord(container);
  const arr = c.rows ?? c.records ?? c.items ?? c.list ?? d.rows ?? d.records;
  return Array.isArray(arr) ? (arr as Row[]) : [];
}

function payloadError(raw: unknown): string | null {
  const d = asRecord(raw);
  if (d.ok === false) return String(d.error ?? "Request failed");
  return null;
}

export type SheetManagerProps = {
  /** When set, loads this tab on first paint (e.g. "Smita Shah" for /smita). */
  defaultSheet?: string;
  /** Optional page heading; defaults to "Sheet Manager". */
  title?: string;
};

export function SheetManager({
  defaultSheet,
  title = "Sheet Manager",
}: SheetManagerProps) {
  const [meta, setMeta] = useState<Meta>({});
  const [rows, setRows] = useState<Row[]>([]);
  const [sheet, setSheet] = useState(defaultSheet || "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sortUrgency, setSortUrgency] = useState(false);

  const [modal, setModal] = useState<{ row: Row; kind: "followup" | "consult" } | null>(
    null,
  );
  const [toast, setToast] = useState<ToastState>(null);
  const [tick, setTick] = useState(0); // bump to recompute colors as "today" moves

  const bump = useCallback(() => setTick((t) => t + 1), []);

  const loadAll = useCallback(async (sheetParam?: string) => {
    setLoading(true);
    setError(null);
    try {
      const q = sheetParam ? `?sheet=${encodeURIComponent(sheetParam)}` : "";
      const [mRes, rRes] = await Promise.all([
        fetch(`/api/meta${q}`, { cache: "no-store" }),
        fetch(`/api/rows${q}`, { cache: "no-store" }),
      ]);
      const mRaw = await mRes.json().catch(() => ({}));
      const rRaw = await rRes.json().catch(() => ({}));
      if (!mRes.ok) throw new Error(payloadError(mRaw) || `Meta failed (HTTP ${mRes.status})`);
      if (!rRes.ok) throw new Error(payloadError(rRaw) || `Rows failed (HTTP ${rRes.status})`);
      const mErr = payloadError(mRaw);
      if (mErr) throw new Error(mErr);
      const rErr = payloadError(rRaw);
      if (rErr) throw new Error(rErr);

      const nm = normalizeMeta(mRaw);
      setMeta(nm);
      setRows(normalizeRows(rRaw));
      setSheet(sheetParam || nm.sheet || nm.sheets?.[0] || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const reloadRows = useCallback(async (sheetParam: string) => {
    const q = sheetParam ? `?sheet=${encodeURIComponent(sheetParam)}` : "";
    const res = await fetch(`/api/rows${q}`, { cache: "no-store" });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payloadError(raw) || `Rows failed (HTTP ${res.status})`);
    const err = payloadError(raw);
    if (err) throw new Error(err);
    setRows(normalizeRows(raw));
  }, []);

  useEffect(() => {
    loadAll(defaultSheet || undefined);
  }, [loadAll, defaultSheet]);

  // Recompute colors on tab focus and around local midnight (a member due "today"
  // flips green -> yellow without a manual refresh).
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") bump();
    };
    document.addEventListener("visibilitychange", onVis);

    let timer: ReturnType<typeof setTimeout>;
    const scheduleMidnight = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
      timer = setTimeout(() => {
        bump();
        scheduleMidnight();
      }, next.getTime() - now.getTime());
    };
    scheduleMidnight();

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      clearTimeout(timer);
    };
  }, [bump]);

  const tz = meta.timezone || FALLBACK_TZ;
  const gap = meta.defaultGapDays ?? FALLBACK_GAP;

  // Prefer server-provided headers; otherwise derive from the first row.
  const headers = useMemo<string[]>(() => {
    if (meta.headers && meta.headers.length) return meta.headers;
    const first = rows[0];
    if (!first) return [];
    return Object.keys(first).filter((k) => k !== "_row" && !k.startsWith("_"));
  }, [meta.headers, rows]);

  const nameKey = useMemo(
    () => meta.nameColumn || headers.find((h) => /name/i.test(h)) || headers[0] || "Name",
    [meta.nameColumn, headers],
  );

  const followupKey = useMemo(
    () =>
      meta.followupColumn ||
      headers.find((h) => /next\s*follow/i.test(h)) ||
      headers.find((h) => /follow.*date/i.test(h)) ||
      "Next Followup Date",
    [meta.followupColumn, headers],
  );

  const prevFollowupKey = useMemo(
    () =>
      meta.lastDoneColumn ||
      // Prefer follow-up "last done", not doctor-consult "last done".
      headers.find((h) => /followup.*last\s*done/i.test(h)) ||
      headers.find((h) => /last\s*done/i.test(h) && !/(doctor|doc|consult)/i.test(h)) ||
      headers.find((h) => /prev.*follow/i.test(h)) ||
      "Followup Last Done",
    [meta.lastDoneColumn, headers],
  );

  const consultKey = useMemo(
    () =>
      meta.consultColumn ||
      headers.find((h) => /next.*(doctor|doc|consult)/i.test(h)) ||
      "Next Doctor Consultation",
    [meta.consultColumn, headers],
  );

  const prevConsultKey = useMemo(
    () =>
      meta.consultLastDoneColumn ||
      headers.find((h) => /(doctor|doc|consult).*last\s*done/i.test(h)) ||
      headers.find((h) => /prev.*(doctor|consult)/i.test(h)) ||
      "Doctor Consultation Last Done",
    [meta.consultLastDoneColumn, headers],
  );

  // The consultation feature only appears once both managed columns exist in the
  // sheet (created by the Apps Script's ensureManagedColumns once you add them).
  const hasConsult = useMemo(
    () => headers.includes(consultKey) && headers.includes(prevConsultKey),
    [headers, consultKey, prevConsultKey],
  );
  const consultGap = meta.consultGapDays ?? FALLBACK_CONSULT_GAP;

  const counselKey = useMemo(
    () =>
      meta.counselColumn ||
      headers.find((h) => /(first|1st).*counsel/i.test(h)) ||
      headers.find((h) => /counsel.*done/i.test(h)) ||
      "First Counselling Done",
    [meta.counselColumn, headers],
  );
  // The first-counselling indicator only appears once its managed column exists.
  const hasCounsel = useMemo(
    () => headers.includes(counselKey),
    [headers, counselKey],
  );

  // Columns shown, in order, between the pinned Next-Followup column and Actions.
  const middle = useMemo<MiddleCol[]>(() => {
    const out: MiddleCol[] = [];
    if (hasConsult) {
      out.push({ t: "docdot" });
      out.push({ t: "date", key: consultKey, role: "nextConsult", label: "Next Doctor Consultation" });
    }
    if (nameKey) out.push({ t: "text", key: nameKey, label: nameKey });
    if (hasCounsel) out.push({ t: "counsel" });
    for (const w of ["Date of Sale", "Order ID", "User ID", "Contact No.", "Plan Duration"]) {
      const h = headers.find((x) => norm(x) === norm(w));
      if (h) out.push({ t: "text", key: h, label: h });
    }
    out.push({ t: "date", key: prevFollowupKey, role: "prevFollowup", label: "Previous Followup Date" });
    if (hasConsult) {
      out.push({ t: "date", key: prevConsultKey, role: "prevConsult", label: "Previous Doctor Consultation" });
    }
    return out;
  }, [hasConsult, hasCounsel, consultKey, prevConsultKey, nameKey, headers, prevFollowupKey]);

  const searchKeys = useMemo(() => {
    const ks = headers.filter((h) => /(\bid\b|name|contact|phone|mobile|client|order)/i.test(h));
    return ks.length ? ks : headers;
  }, [headers]);

  const followupOf = useCallback(
    (r: Row): string | null => {
      const v = r[followupKey];
      return v == null || v === "" ? null : String(v);
    },
    [followupKey],
  );

  const pendingCount = useMemo(() => {
    void tick;
    return rows.filter((r) => {
      const c = getDietColor(followupOf(r), tz);
      return c === "yellow" || c === "red" || c === "black";
    }).length;
  }, [rows, followupOf, tz, tick]);

  const visibleRows = useMemo(() => {
    void tick; // recompute colors when "today" advances
    let out = rows;

    const q = search.trim().toLowerCase();
    if (q) {
      out = out.filter((r) =>
        searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(q)),
      );
    }

    if (filter === "pending") {
      out = out.filter((r) => {
        const c = getDietColor(followupOf(r), tz);
        return c === "yellow" || c === "red" || c === "black";
      });
    }

    if (sortUrgency) {
      out = [...out].sort(
        (a, b) =>
          urgencyRank(getDietColor(followupOf(a), tz)) -
          urgencyRank(getDietColor(followupOf(b), tz)),
      );
    }

    return out;
  }, [rows, search, filter, sortUrgency, searchKeys, followupOf, tz, tick]);

  const markFollowupDone = useCallback(
    async (rowNum: number, nextDate: string): Promise<boolean> => {
      try {
        const q = sheet ? `?sheet=${encodeURIComponent(sheet)}` : "";
        const res = await fetch(`/api/followup/${rowNum}${q}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nextDate }),
        });
        const raw = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payloadError(raw) || `HTTP ${res.status}`);
        const err = payloadError(raw);
        if (err) throw new Error(err);
        await reloadRows(sheet); // keep _row numbers + all colors fresh
        setToast({ type: "success", msg: `Follow-up done — next on ${nextDate}` });
        return true;
      } catch (e) {
        setToast({
          type: "error",
          msg: `Failed: ${e instanceof Error ? e.message : String(e)}`,
        });
        return false;
      }
    },
    [sheet, reloadRows],
  );

  // Mark a doctor consultation done: stamp previous = today, next = chosen date.
  // Uses the generic `update` action (no dedicated backend action needed).
  const markConsultDone = useCallback(
    async (rowNum: number, nextDate: string): Promise<boolean> => {
      try {
        const today = todayYMD(tz);
        const q = sheet ? `?sheet=${encodeURIComponent(sheet)}` : "";
        const res = await fetch(`/api/rows/${rowNum}${q}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            record: { [prevConsultKey]: today, [consultKey]: nextDate },
          }),
        });
        const raw = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payloadError(raw) || `HTTP ${res.status}`);
        const err = payloadError(raw);
        if (err) throw new Error(err);
        const updated = asRecord(raw).data as Row | undefined;
        if (updated && Number.isFinite(Number(updated._row))) {
          setRows((prev) =>
            prev.map((r) => (Number(r._row) === rowNum ? { ...r, ...updated } : r)),
          );
        } else {
          await reloadRows(sheet);
        }
        setToast({ type: "success", msg: `Consultation done — next on ${nextDate}` });
        return true;
      } catch (e) {
        setToast({
          type: "error",
          msg: `Failed: ${e instanceof Error ? e.message : String(e)}`,
        });
        return false;
      }
    },
    [sheet, tz, prevConsultKey, consultKey, reloadRows],
  );

  const deleteRow = useCallback(
    async (r: Row) => {
      const rowNum = Number(r._row);
      if (!Number.isFinite(rowNum)) return;
      const name = String(r[nameKey] ?? `row ${rowNum}`);
      if (
        !window.confirm(
          `Delete "${name}"? This removes the row from the sheet and cannot be undone.`,
        )
      )
        return;
      try {
        const q = sheet ? `?sheet=${encodeURIComponent(sheet)}` : "";
        const res = await fetch(`/api/rows/${rowNum}${q}`, { method: "DELETE" });
        const raw = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payloadError(raw) || `HTTP ${res.status}`);
        const err = payloadError(raw);
        if (err) throw new Error(err);
        await reloadRows(sheet);
        setToast({ type: "success", msg: `Deleted ${name}` });
      } catch (e) {
        setToast({
          type: "error",
          msg: `Delete failed: ${e instanceof Error ? e.message : String(e)}`,
        });
      }
    },
    [sheet, nameKey, reloadRows],
  );

  const notify = useCallback(
    (type: "success" | "error" | "info", msg: string) => setToast({ type, msg }),
    [],
  );

  // Inline edit of a single date cell via the generic `update` action.
  const updateCell = useCallback(
    async (rowNum: number, col: string, ymd: string): Promise<void> => {
      const q = sheet ? `?sheet=${encodeURIComponent(sheet)}` : "";
      const res = await fetch(`/api/rows/${rowNum}${q}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record: { [col]: ymd } }),
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payloadError(raw) || `HTTP ${res.status}`);
      const err = payloadError(raw);
      if (err) throw new Error(err);
      const updated = asRecord(raw).data as Row | undefined;
      if (updated && Number.isFinite(Number(updated._row))) {
        setRows((prev) =>
          prev.map((r) => (Number(r._row) === rowNum ? { ...r, ...updated } : r)),
        );
      } else {
        await reloadRows(sheet);
      }
    },
    [sheet, reloadRows],
  );

  // Mark first counselling done/undone via the generic `update` action
  // (done stamps today's date so the cell is truthy → green; undone clears it → red).
  const markCounsel = useCallback(
    async (rowNum: number, done: boolean): Promise<void> => {
      await updateCell(rowNum, counselKey, done ? todayYMD(tz) : "");
    },
    [updateCell, counselKey, tz],
  );

  const sheets = meta.sheets ?? (sheet ? [sheet] : []);

  function renderCell(h: string, r: Row): string {
    const v = r[h];
    if (
      h === followupKey ||
      h === prevFollowupKey ||
      h === consultKey ||
      h === prevConsultKey ||
      /date/i.test(h)
    ) {
      return fmtDate(v, tz);
    }
    if (v == null) return "";
    return String(v);
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="text-sm text-gray-500">
              Members, follow-ups &amp; consultations from Google Sheets
              {defaultSheet ? (
                <>
                  {" "}
                  · default tab <span className="font-medium text-gray-700">{defaultSheet}</span>
                </>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="sheet" className="text-sm text-gray-600">
              Sheet
            </label>
            <select
              id="sheet"
              value={sheet}
              onChange={(e) => {
                setSheet(e.target.value);
                loadAll(e.target.value);
              }}
              disabled={loading || sheets.length === 0}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm disabled:opacity-60"
            >
              {sheets.length === 0 && <option value="">—</option>}
              {sheets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              onClick={() => loadAll(sheet || undefined)}
              disabled={loading}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-60"
            >
              Refresh
            </button>
          </div>
        </div>
      </header>

      {/* Toolbar */}
      <div className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, name, contact…"
            className="w-64 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <div className="flex items-center gap-1">
            <button
              onClick={() => setFilter("all")}
              className={`rounded-full px-3 py-1.5 text-sm ${
                filter === "all"
                  ? "bg-blue-600 text-white"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              All ({rows.length})
            </button>
            <button
              onClick={() => setFilter("pending")}
              className={`rounded-full px-3 py-1.5 text-sm ${
                filter === "pending"
                  ? "bg-blue-600 text-white"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              Follow-up pending ({pendingCount})
            </button>
          </div>
          <button
            onClick={() => setSortUrgency((v) => !v)}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              sortUrgency
                ? "border-blue-600 bg-blue-50 text-blue-700"
                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {sortUrgency ? "Sorted by urgency ✓" : "Sort by urgency"}
          </button>
          <div className="ml-auto">
            <Legend />
          </div>
        </div>
      </div>

      {/* Content */}
      <main className="flex-1 px-4 pb-10">
        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-medium">Couldn’t load data</p>
            <p className="mt-1 break-words">{error}</p>
            <button
              onClick={() => loadAll(sheet || undefined)}
              className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center gap-2 py-10 text-gray-500">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
            Loading members…
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-gray-500">
            No members {search || filter !== "all" ? "match the current filters" : "found"}.
          </div>
        ) : (
          <div
            className="overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm"
            style={{ maxHeight: "calc(100vh - 220px)" }}
          >
            <table className="min-w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-30 w-16 border-b border-gray-200 bg-gray-100 px-3 py-2 text-center text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Diet
                  </th>
                  <th className="sticky left-16 top-0 z-30 whitespace-nowrap border-b border-r border-gray-200 bg-gray-100 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    {followupKey}
                  </th>
                  {middle.map((c, ci) => (
                    <th
                      key={ci}
                      className={`sticky top-0 z-20 whitespace-nowrap border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600 ${
                        c.t === "docdot" ? "text-center" : "text-left"
                      }`}
                    >
                      {c.t === "docdot" ? "Doc" : c.t === "counsel" ? "1st Counselling" : c.label}
                    </th>
                  ))}
                  <th className="sticky right-0 top-0 z-30 border-b border-l border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r, i) => {
                  const fv = followupOf(r);
                  const color = getDietColor(fv, tz);
                  const rowNum = Number(r._row);
                  const validRow = Number.isFinite(rowNum);
                  const key = validRow ? `row-${rowNum}` : `idx-${i}`;
                  return (
                    <tr key={key} className="group">
                      <td className="sticky left-0 z-10 w-16 border-b border-gray-100 bg-white px-3 py-2 text-center align-middle group-hover:bg-gray-50">
                        <DietDot color={color} title={describeFollowup(fv, tz)} />
                      </td>
                      <td className="sticky left-16 z-10 whitespace-nowrap border-b border-r border-gray-100 bg-white px-2 py-1 group-hover:bg-gray-50">
                        <DateCell
                          value={r[followupKey]}
                          tz={tz}
                          min={fmtDate(r[prevFollowupKey], tz) || undefined}
                          disabled={!validRow}
                          label="Next follow-up"
                          onSave={(ymd) => updateCell(rowNum, followupKey, ymd)}
                          notify={notify}
                        />
                      </td>
                      {middle.map((c, ci) => {
                        if (c.t === "docdot") {
                          const cv = dateStr(r[consultKey]);
                          return (
                            <td
                              key={ci}
                              className="border-b border-gray-100 px-3 py-2 text-center align-middle group-hover:bg-gray-50"
                            >
                              <DietDot
                                color={getConsultColor(cv, tz)}
                                title={describeConsult(cv, tz)}
                              />
                            </td>
                          );
                        }
                        if (c.t === "counsel") {
                          const done = dateStr(r[counselKey]) !== null;
                          return (
                            <td
                              key={ci}
                              className="border-b border-gray-100 px-3 py-2 text-center align-middle group-hover:bg-gray-50"
                            >
                              <CounselCell
                                done={done}
                                disabled={!validRow}
                                onMark={(d) => markCounsel(rowNum, d)}
                                notify={notify}
                              />
                            </td>
                          );
                        }
                        if (c.t === "date") {
                          const min =
                            c.role === "nextConsult"
                              ? fmtDate(r[prevConsultKey], tz) || undefined
                              : undefined;
                          const max =
                            c.role === "prevConsult"
                              ? fmtDate(r[consultKey], tz) || undefined
                              : c.role === "prevFollowup"
                                ? fmtDate(r[followupKey], tz) || undefined
                                : undefined;
                          const cellLabel =
                            c.role === "nextConsult"
                              ? "Next consultation"
                              : c.role === "prevConsult"
                                ? "Previous consultation"
                                : "Previous follow-up";
                          return (
                            <td
                              key={ci}
                              className="whitespace-nowrap border-b border-gray-100 px-2 py-1 group-hover:bg-gray-50"
                            >
                              <DateCell
                                value={r[c.key]}
                                tz={tz}
                                min={min}
                                max={max}
                                disabled={!validRow}
                                label={cellLabel}
                                onSave={(ymd) => updateCell(rowNum, c.key, ymd)}
                                notify={notify}
                              />
                            </td>
                          );
                        }
                        return (
                          <td
                            key={ci}
                            className={`whitespace-nowrap border-b border-gray-100 px-3 py-2 group-hover:bg-gray-50 ${
                              c.key === nameKey ? "font-medium text-gray-900" : "text-gray-700"
                            }`}
                          >
                            {renderCell(c.key, r)}
                          </td>
                        );
                      })}
                      <td className="sticky right-0 z-10 whitespace-nowrap border-b border-l border-gray-100 bg-white px-3 py-2 text-right group-hover:bg-gray-50">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setModal({ row: r, kind: "followup" })}
                            disabled={!validRow}
                            title="Mark follow-up done & schedule next"
                            className="rounded-md bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            Follow-up
                          </button>
                          {hasConsult && (
                            <button
                              onClick={() => setModal({ row: r, kind: "consult" })}
                              disabled={!validRow}
                              title="Mark doctor consultation done & schedule next"
                              className="rounded-md bg-teal-600 px-2 py-1 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-50"
                            >
                              Consult
                            </button>
                          )}
                          <button
                            onClick={() => deleteRow(r)}
                            disabled={!validRow}
                            title="Delete member"
                            className="rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && (
          <p className="mt-3 text-xs text-gray-500">
            Showing {visibleRows.length} of {rows.length} members · timezone {tz} ·
            follow-up column “{followupKey}”
          </p>
        )}
      </main>

      {modal?.kind === "followup" && (
        <ScheduleModal
          member={modal.row}
          nameKey={nameKey}
          currentKey={followupKey}
          tz={tz}
          defaultGapDays={gap}
          title="Mark follow-up done & schedule next"
          nextLabel="Next follow-up date"
          currentLabel="Current next follow-up"
          colorOf={getDietColor}
          describe={describeFollowup}
          onClose={() => setModal(null)}
          onSubmit={markFollowupDone}
        />
      )}
      {modal?.kind === "consult" && (
        <ScheduleModal
          member={modal.row}
          nameKey={nameKey}
          currentKey={consultKey}
          tz={tz}
          defaultGapDays={consultGap}
          title="Mark doctor consultation done & schedule next"
          nextLabel="Next consultation date"
          currentLabel="Current next consultation"
          minDate={todayYMD(tz)}
          colorOf={getConsultColor}
          describe={describeConsult}
          onClose={() => setModal(null)}
          onSubmit={markConsultDone}
        />
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}
