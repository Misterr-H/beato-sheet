# Sheet Manager

Next.js (App Router) + TypeScript app that manages members from a Google Sheet via
an Apps Script Web App. It shows client metadata, a color-coded **Diet** dot driven by
each member's next follow-up date, and a **"Mark follow-up done & schedule next"** action.

The Apps Script URL and token are **never** exposed to the browser — every call is
proxied through Next.js Route Handlers, so the secret stays server-side and CORS is avoided.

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

## How it works

| Layer | File | Notes |
| --- | --- | --- |
| Server client | `lib/gas.ts` | `gasGet` / `gasPost`; `redirect:"follow"` for the 302 to `script.googleusercontent.com`; POSTs sent as `text/plain` to skip the CORS preflight. |
| Proxy routes | `app/api/meta`, `app/api/rows`, `app/api/rows/[row]`, `app/api/followup/[row]` | All accept optional `?sheet=`, defaulting to `GAS_DEFAULT_SHEET`. |
| Follow-up color | `lib/followupStatus.ts` | Date-only comparison in the sheet timezone. `>=1d` green · `today` yellow · `-1d` red · `< -1d` black · none gray. |
| Diet dot | `components/DietDot.tsx` | Solid circle + tooltip ("Follow-up in 3 days", "Overdue by 1 day", …). |
| Table UI | `app/page.tsx` | Sticky header + sticky Diet/Name columns, search, sheet switcher, filter chips, urgency sort, legend. |
| Action modal | `components/FollowupModal.tsx` | Days-from-today input synced with a date picker; posts `nextDate`, then re-fetches rows. |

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
