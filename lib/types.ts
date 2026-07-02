// Shapes returned by the Apps Script Web App. Everything is optional because the
// client normalises defensively (the backend contract can vary per deployment).

export type Meta = {
  /** The sheet these headers/rows belong to. */
  sheet?: string;
  /** All available sheet/tab names, for the sheet switcher. */
  sheets?: string[];
  /** Column headers in sheet order (up to ~42 columns). */
  headers?: string[];
  /** IANA timezone of the sheet, e.g. "Asia/Kolkata". */
  timezone?: string;
  /** Column that holds the next follow-up date, e.g. "Next Followup Date". */
  followupColumn?: string;
  /** Column stamped when a follow-up is completed, e.g. "Followup Last Done". */
  lastDoneColumn?: string;
  /** Default number of days until the next follow-up (e.g. 6). */
  defaultGapDays?: number;
  /** Column that holds the next doctor consultation date. */
  consultColumn?: string;
  /** Column stamped when a consultation is completed (the "previous" consult). */
  consultLastDoneColumn?: string;
  /** Default number of days until the next consultation (e.g. 30). */
  consultGapDays?: number;
  /** Column that flags whether first counselling is done (truthy = done). */
  counselColumn?: string;
  /** Optional explicit ID / Name column names. */
  idColumn?: string;
  nameColumn?: string;
};

/** A member row. `_row` is the 1-based sheet row number used by update/delete/followup. */
export type Row = Record<string, unknown> & { _row?: number };

export type ToastState = { type: "success" | "error" | "info"; msg: string } | null;
