import { NextResponse } from "next/server";
import { gasGet, gasPost, DEFAULT_SHEET, errMessage } from "@/lib/gas";

export const dynamic = "force-dynamic";

function sheetFrom(req: Request): string {
  return new URL(req.url).searchParams.get("sheet") || DEFAULT_SHEET;
}

function recordFrom(body: unknown): unknown {
  if (body && typeof body === "object" && "record" in body) {
    return (body as Record<string, unknown>).record;
  }
  return body;
}

// GET /api/rows?sheet=Name  ->  list members
export async function GET(req: Request) {
  const sheet = sheetFrom(req);
  try {
    const data = await gasGet({ action: "list", sheet });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errMessage(err) }, { status: 502 });
  }
}

// POST /api/rows?sheet=Name  { record: {...} }  ->  create a member
export async function POST(req: Request) {
  const sheet = sheetFrom(req);
  try {
    const body = await req.json().catch(() => ({}));
    const data = await gasPost({ action: "create", sheet, record: recordFrom(body) });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errMessage(err) }, { status: 502 });
  }
}
