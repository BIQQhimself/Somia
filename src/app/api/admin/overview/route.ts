import { NextResponse } from "next/server";
import { buildAdminOverview, currentAdmin } from "@/lib/admin";

export const runtime = "nodejs";

export async function GET() {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(buildAdminOverview());
}
