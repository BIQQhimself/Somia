import { NextResponse } from "next/server";
import { currentAdmin, listAdminAuditRows } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const url = new URL(request.url);
  const limit = Number(url.searchParams.get("limit") ?? 200);
  return NextResponse.json({ audit: listAdminAuditRows(Number.isFinite(limit) ? limit : 200) });
}
