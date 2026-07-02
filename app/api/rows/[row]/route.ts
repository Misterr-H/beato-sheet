import { NextResponse } from "next/server";
import { gasPost, DEFAULT_SHEET, errMessage } from "@/lib/gas";

export const dynamic = "force-dynamic";

// Next.js 16: dynamic route params are async (a Promise).
type Ctx = { params: Promise<{ row: string }> };

function sheetFrom(req: Request): string {
  return new URL(req.url).searchParams.get("sheet") || DEFAULT_SHEET;
}

function toRow(row: string): number | string {
  const n = Number(row);
  return Number.isFinite(n) ? n : row;
}

function recordFrom(body: unknown): unknown {
  if (body && typeof body === "object" && "record" in body) {
    return (body as Record<string, unknown>).record;
  }
  return body;
}

// PUT /api/rows/12?sheet=Name  { record: {...} }  ->  update a member
export async function PUT(req: Request, ctx: Ctx) {
  const { row } = await ctx.params;
  const sheet = sheetFrom(req);
  try {
    const body = await req.json().catch(() => ({}));
    const data = await gasPost({
      action: "update",
      sheet,
      row: toRow(row),
      record: recordFrom(body),
    });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errMessage(err) }, { status: 502 });
  }
}

// DELETE /api/rows/12?sheet=Name  ->  delete a member
export async function DELETE(req: Request, ctx: Ctx) {
  const { row } = await ctx.params;
  const sheet = sheetFrom(req);
  try {
    const data = await gasPost({ action: "delete", sheet, row: toRow(row) });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errMessage(err) }, { status: 502 });
  }
}
