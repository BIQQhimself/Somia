import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { buildDashboard } from "@/lib/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(buildDashboard(user), {
    headers: { "Cache-Control": "no-store" },
  });
}
