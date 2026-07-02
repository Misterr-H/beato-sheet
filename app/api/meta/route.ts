import { NextResponse } from "next/server";
import { gasGet, DEFAULT_SHEET, errMessage } from "@/lib/gas";

export const dynamic = "force-dynamic";

// GET /api/meta?sheet=Name  ->  { headers, sheets, timezone, followupColumn, ... }
export async function GET(req: Request) {
  const sheet = new URL(req.url).searchParams.get("sheet") || DEFAULT_SHEET;
  try {
    const data = await gasGet({ action: "meta", sheet });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errMessage(err) }, { status: 502 });
  }
}
