# Sheet Manager

Next.js (App Router) + TypeScript app that manages members from a Google Sheet via
an Apps Script Web App. It shows client metadata, a color-coded **Diet** dot driven by
each member's next follow-up date, and a **"Mark follow-up done & schedule next"** action.

The Apps Script URL and token are **never** exposed to the browser — every call is
proxied through Next.js Route Handlers, so the secret stays server-side and CORS is avoided.

## Connected spreadsheet

- **Spreadsheet**: [Beato members sheet](https://docs.google.com/spreadsheets/d/1MQRdg9YH7k170pd69MqIQEo4oERmx3a9biXZVi5iAsM)
- **Tabs** (switcher in the UI): e.g. `Shiwangi Mehta` (default), `Smita Shah`, …
- **Apps Script source of truth in this repo**: [`apps-script/Code.gs`](apps-script/Code.gs)  
  Paste into **Extensions → Apps Script**, then **Deploy → Manage deployments → Edit → New version** (or New deployment) so the live `/exec` URL picks up changes.

## Setup

`.env.local` (already created, git-ignored):

```
GAS_WEB_APP_URL=https://script.google.com/macros/s/.../exec
GAS_API_TOKEN=
GAS_DEFAULT_SHEET=Shiwangi Mehta
```

```bash
npm run dev     # http://localhost:3000 (falls back to :3002 if 3000 is busy)
```

| Path | Default tab |
| --- | --- |
| `/` | `GAS_DEFAULT_SHEET` (usually **Shiwangi Mehta**) |
| `/smita` | **Smita Shah** |

## How it works

| Layer | File | Notes |
| --- | --- | --- |
| Apps Script backend | `apps-script/Code.gs` | Bound to the spreadsheet; `meta` / `list` / CRUD / `markfollowup`. Safe `normalizeOut` (invalid Dates → blank, not throw). |
| Server client | `lib/gas.ts` | `gasGet` / `gasPost`; `redirect:"follow"` for the 302 to `script.googleusercontent.com`; POSTs sent as `text/plain` to skip the CORS preflight. |
| Proxy routes | `app/api/meta`, `app/api/rows`, `app/api/rows/[row]`, `app/api/followup/[row]` | All accept optional `?sheet=`, defaulting to `GAS_DEFAULT_SHEET`. |
| Dates | `lib/date.ts` | Parses ISO, `YYYY-MM-DD`, and `DD/MM/YYYY`; never throws on bad cells. |
| Follow-up color | `lib/followupStatus.ts` | Date-only comparison in the sheet timezone. `>=1d` green · `today` yellow · `-1d` red · `< -1d` black · none gray. |
| Diet dot | `components/DietDot.tsx` | Solid circle + tooltip ("Follow-up in 3 days", "Overdue by 1 day", …). |
| Table UI | `app/page.tsx` | Sticky header + sticky Diet/Name columns, search, sheet switcher, filter chips, urgency sort, legend. |
| Action modal | `components/ScheduleModal.tsx` | Days-from-today input synced with a date picker; posts `nextDate`, then re-fetches rows. |

### Backend contract (auto-detected)

- `meta` → `{ ok, data: { sheetName, sheets, headers, timezone, followupColumn, lastDoneColumn, defaultGapDays } }`
- `list` → `{ ok, data: { headers, rows: [{ _row, ...columns }] } }`

The client normalises these shapes defensively, and reads the follow-up column name from
`meta.followupColumn` (currently *"Next Followup Date"*) rather than hard-coding it, so it
stays universal across sheets.

### Notes

- Colors recompute on mount, on tab focus (`visibilitychange`), and at local midnight, so a
  member that becomes due flips green → yellow without a manual refresh.
- The **Mark done** and **Delete** actions mutate the live Google Sheet.

## Built on

Next.js 16 · React 19 · Tailwind CSS v4.
