import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    getDb().prepare("SELECT 1").get();
  } catch {
    database = "error";
  }
  return NextResponse.json(
    {
      ok: database === "ok",
      service: "somnia",
      database,
      time: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
    },
    {
      status: database === "ok" ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
