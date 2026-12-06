import { NextResponse } from "next/server";
import { currentAdmin, listAdminTradeRows } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const url = new URL(request.url);
  return NextResponse.json({
    trades: listAdminTradeRows({
      query: url.searchParams.get("query") ?? undefined,
      environment: url.searchParams.get("environment") ?? undefined,
      outcome: url.searchParams.get("outcome") ?? undefined,
      state: url.searchParams.get("state") ?? undefined,
      limit: Number(url.searchParams.get("limit") ?? 100),
    }),
  });
}
