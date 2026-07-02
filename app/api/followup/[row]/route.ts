import { NextResponse } from "next/server";
import { gasPost, DEFAULT_SHEET, errMessage } from "@/lib/gas";

export const dynamic = "force-dynamic";

// Next.js 16: dynamic route params are async (a Promise).
type Ctx = { params: Promise<{ row: string }> };

// POST /api/followup/12?sheet=Name  { nextDate?: "YYYY-MM-DD" }
// Backend stamps "Followup Last Done" = today and "Next Followup Date" = nextDate.
// If nextDate is omitted, the Apps Script applies its own default gap (6 days).
export async function POST(req: Request, ctx: Ctx) {
  const { row } = await ctx.params;
  const sheet = new URL(req.url).searchParams.get("sheet") || DEFAULT_SHEET;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const nextDate = typeof body.nextDate === "string" ? body.nextDate : undefined;

    const n = Number(row);
    const payload: Record<string, unknown> = {
      action: "markfollowup",
      sheet,
      row: Number.isFinite(n) ? n : row,
    };
    if (nextDate) payload.nextDate = nextDate;

    const data = await gasPost(payload);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errMessage(err) }, { status: 502 });
  }
}
