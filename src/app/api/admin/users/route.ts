import { NextResponse } from "next/server";
import { currentAdmin, listAdminUserRows } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const url = new URL(request.url);
  return NextResponse.json({
    users: listAdminUserRows({
      query: url.searchParams.get("query") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      role: url.searchParams.get("role") ?? undefined,
      limit: Number(url.searchParams.get("limit") ?? 100),
    }),
  });
}
