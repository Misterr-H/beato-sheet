/**
 * UNIVERSAL SHEET <-> WEB API BACKEND (Google Apps Script)
 * ---------------------------------------------------------
 * Works in ANY Google Sheet. Paste into Extensions > Apps Script,
 * then Deploy > New deployment > Web app (Execute as: Me,
 * Who has access: Anyone). Copy the /exec URL into your Next.js app.
 *
 * Bound spreadsheet (example):
 *   https://docs.google.com/spreadsheets/d/1MQRdg9YH7k170pd69MqIQEo4oERmx3a9biXZVi5iAsM
 * Tabs: "Shiwangi Mehta", "Smita Shah", …
 *
 * SELF-HEALING FOLLOW-UP COLUMNS
 * On first use it ensures management columns exist (created if missing,
 * at the right edge of the header row):
 *   - "Next Followup Date"
 *   - "Followup Last Done"
 *   - "Next Doctor Consultation"
 *   - "Doctor Consultation Last Done"
 *   - "First Counselling Done"
 *
 * Row identity: header row is row 1. Data rows are addressed by their
 * 1-based sheet row number ("_row"), returned with every record.
 *
 * IMPORTANT: normalizeOut must never call toISOString() on an invalid Date
 * (common on messy tabs). That throws "Invalid time value" and aborts list.
 */

// ====== CONFIG ======
const DEFAULT_SHEET_NAME = 'Shiwangi Mehta'; // fallback tab; change or omit freely
const HEADER_ROW = 1;
const FOLLOWUP_COL   = 'Next Followup Date';  // managed column (auto-created)
const LAST_DONE_COL  = 'Followup Last Done';  // managed column (auto-created)
const DEFAULT_GAP_DAYS = 6;                    // default gap when marking done
const CONSULT_COL              = 'Next Doctor Consultation';
const CONSULT_LAST_DONE_COL    = 'Doctor Consultation Last Done';
const DEFAULT_CONSULT_GAP_DAYS = 30;
const COUNSEL_COL = 'First Counselling Done';
// Shared secret. Leave '' to disable auth, or set a token and send it
// from the client as ?token=... / body.token. Recommended for writes.
const API_TOKEN = '';
// ====================

function doGet(e)  { return handleRequest(e, 'GET'); }
function doPost(e) { return handleRequest(e, 'POST'); }

function handleRequest(e, method) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    let body = {};
    if (e && e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch (err) { body = {}; }
    }
    const action = (body.action || params.action || (method === 'GET' ? 'list' : 'create')).toLowerCase();
    const token = body.token || params.token || '';

    const mutating = ['create','update','delete','bulkupdate','markfollowup'].indexOf(action) !== -1;
    if (API_TOKEN && mutating && token !== API_TOKEN) {
      return json({ ok: false, error: 'Unauthorized' });
    }

    const sheetName = body.sheet || params.sheet || '';
    const sheet = resolveSheet(sheetName);
    if (!sheet) return json({ ok: false, error: 'Sheet not found' });

    ensureManagedColumns(sheet); // self-healing

    switch (action) {
      case 'meta':         return json({ ok: true, data: getMeta(sheet) });
      case 'list':         return json({ ok: true, data: listRows(sheet) });
      case 'get':          return json({ ok: true, data: getRow(sheet, Number(body.row || params.row)) });
      case 'create':       return json({ ok: true, data: createRow(sheet, body.record || {}) });
      case 'update':       return json({ ok: true, data: updateRow(sheet, Number(body.row), body.record || {}) });
      case 'delete':       return json({ ok: true, data: deleteRow(sheet, Number(body.row || params.row)) });
      case 'bulkupdate':   return json({ ok: true, data: bulkUpdate(sheet, body.records || []) });
      case 'markfollowup': return json({ ok: true, data: markFollowup(sheet, Number(body.row), body.nextDate) });
      default:             return json({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function resolveSheet(name) {
  const ss = SpreadsheetApp.getActive();
  if (name) { const s = ss.getSheetByName(name); if (s) return s; }
  if (DEFAULT_SHEET_NAME) { const d = ss.getSheetByName(DEFAULT_SHEET_NAME); if (d) return d; }
  const all = ss.getSheets();
  for (let i = 0; i < all.length; i++) { if (!all[i].isSheetHidden()) return all[i]; }
  return all[0] || null;
}

/** Ensure managed columns exist; append if missing. */
function ensureManagedColumns(sheet) {
  const headers = getHeadersRaw(sheet);
  const managed = [FOLLOWUP_COL, LAST_DONE_COL, CONSULT_COL, CONSULT_LAST_DONE_COL, COUNSEL_COL];
  let lastCol = sheet.getLastColumn();
  managed.forEach(function (name) {
    const exists = headers.some(function (h) { return String(h).trim() === name; });
    if (!exists) {
      lastCol += 1;
      sheet.getRange(HEADER_ROW, lastCol).setValue(name);
      headers.push(name);
    }
  });
}

function getHeadersRaw(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  return sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
}

function getHeaders(sheet) {
  return getHeadersRaw(sheet).map(function (h, i) {
    const label = String(h == null ? '' : h).trim();
    return label || ('Column ' + (i + 1));
  });
}

function colIndex(sheet, name) { // 1-based, 0 if not found
  const headers = getHeaders(sheet);
  for (let i = 0; i < headers.length; i++) { if (headers[i] === name) return i + 1; }
  return 0;
}

function getMeta(sheet) {
  const headers = getHeaders(sheet);
  const ss = SpreadsheetApp.getActive();
  return {
    spreadsheetName: ss.getName(),
    sheetName: sheet.getName(),
    sheets: ss.getSheets().map(function (s) { return s.getName(); }),
    headers: headers,
    followupColumn: FOLLOWUP_COL,
    lastDoneColumn: LAST_DONE_COL,
    defaultGapDays: DEFAULT_GAP_DAYS,
    consultColumn: CONSULT_COL,
    consultLastDoneColumn: CONSULT_LAST_DONE_COL,
    consultGapDays: DEFAULT_CONSULT_GAP_DAYS,
    counselColumn: COUNSEL_COL,
    timezone: getTz(),
    rowCount: Math.max(0, sheet.getLastRow() - HEADER_ROW)
  };
}

function listRows(sheet) {
  const headers = getHeaders(sheet);
  const lastRow = sheet.getLastRow();
  const lastCol = headers.length;
  if (lastRow <= HEADER_ROW || lastCol < 1) return { headers: headers, rows: [] };
  // 4-arg getRange(row, column, numRows, numColumns)
  const values = sheet.getRange(HEADER_ROW + 1, 1, lastRow - HEADER_ROW, lastCol).getValues();
  const rows = [];
  for (let r = 0; r < values.length; r++) {
    const rowNumber = HEADER_ROW + 1 + r;
    const isEmpty = values[r].every(function (c) { return c === '' || c === null; });
    if (isEmpty) continue;
    rows.push(rowToObject(headers, values[r], rowNumber));
  }
  return { headers: headers, rows: rows };
}

function getRow(sheet, rowNumber) {
  const headers = getHeaders(sheet);
  if (!rowNumber || rowNumber <= HEADER_ROW) throw new Error('Invalid row');
  const values = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
  return rowToObject(headers, values, rowNumber);
}

function createRow(sheet, record) {
  const headers = getHeaders(sheet);
  const rowValues = headers.map(function (h) {
    return record.hasOwnProperty(h) ? normalizeIn(record[h]) : '';
  });
  sheet.appendRow(rowValues);
  return rowToObject(headers, rowValues, sheet.getLastRow());
}

function updateRow(sheet, rowNumber, record) {
  const headers = getHeaders(sheet);
  if (!rowNumber || rowNumber <= HEADER_ROW) throw new Error('Invalid row');
  const range = sheet.getRange(rowNumber, 1, 1, headers.length);
  const current = range.getValues()[0];
  const next = headers.map(function (h, i) {
    return record.hasOwnProperty(h) ? normalizeIn(record[h]) : current[i];
  });
  range.setValues([next]);
  return rowToObject(headers, next, rowNumber);
}

function deleteRow(sheet, rowNumber) {
  if (!rowNumber || rowNumber <= HEADER_ROW) throw new Error('Invalid row');
  sheet.deleteRow(rowNumber);
  return { deleted: rowNumber };
}

function bulkUpdate(sheet, records) {
  const results = [];
  for (let i = 0; i < records.length; i++) {
    const item = records[i];
    results.push(updateRow(sheet, Number(item._row || item.row), item.record || {}));
  }
  return results;
}

/**
 * Mark a follow-up done: stamps "Followup Last Done" = today and sets
 * "Next Followup Date" = nextDate (client sends the chosen date). If no
 * nextDate is given, defaults to today + DEFAULT_GAP_DAYS.
 */
function markFollowup(sheet, rowNumber, nextDate) {
  if (!rowNumber || rowNumber <= HEADER_ROW) throw new Error('Invalid row');
  const tz = getTz();
  const today = new Date();
  let next;
  if (nextDate) {
    next = parseDateOnly(nextDate);
  } else {
    next = new Date();
    next.setDate(next.getDate() + DEFAULT_GAP_DAYS);
  }
  const record = {};
  record[LAST_DONE_COL] = Utilities.formatDate(today, tz, 'yyyy-MM-dd');
  record[FOLLOWUP_COL]  = Utilities.formatDate(next,  tz, 'yyyy-MM-dd');
  return updateRow(sheet, rowNumber, record);
}

/** Spreadsheet timezone with a safe fallback. */
function getTz() {
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  return tz || Session.getScriptTimeZone() || 'Asia/Kolkata';
}

/** Accepts 'yyyy-MM-dd' or ISO; returns a Date at local midnight. */
function parseDateOnly(s) {
  const str = String(s);
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(str);
  if (isNaN(d.getTime())) throw new Error('Invalid date: ' + s);
  return d;
}

function rowToObject(headers, values, rowNumber) {
  const obj = { _row: rowNumber };
  for (let i = 0; i < headers.length; i++) obj[headers[i]] = normalizeOut(values[i]);
  return obj;
}

/**
 * Serialize a cell for JSON. MUST tolerate invalid Date objects — calling
 * toISOString() on them throws RangeError: Invalid time value and kills the
 * entire list response (seen on the Smita Shah tab with messy date cells).
 */
function normalizeOut(v) {
  if (v instanceof Date) {
    var t = v.getTime();
    if (isNaN(t)) return '';
    try {
      // Date-only string in spreadsheet TZ avoids UTC day-shift surprises.
      return Utilities.formatDate(v, getTz(), 'yyyy-MM-dd');
    } catch (e1) {
      try {
        return v.toISOString();
      } catch (e2) {
        return '';
      }
    }
  }
  // Sheets error values (#REF!, #VALUE!, …) show up as objects — stringify safely.
  if (v !== null && typeof v === 'object') {
    try { return String(v); } catch (e) { return ''; }
  }
  return v;
}

function normalizeIn(v)  { return (v === null || v === undefined) ? '' : v; }

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Sheet API')
    .addItem('About / Setup', 'showApiInfo').addToUi();
}

function showApiInfo() {
  SpreadsheetApp.getUi().alert('Sheet API',
    'Deploy as Web app (Deploy > New deployment > Web app), then use the /exec URL in your Next.js app.\n\n' +
    'Managed columns: "' + FOLLOWUP_COL + '" and "' + LAST_DONE_COL + '" (auto-created).\n' +
    'Default sheet: ' + DEFAULT_SHEET_NAME,
    SpreadsheetApp.getUi().ButtonSet.OK);
}
