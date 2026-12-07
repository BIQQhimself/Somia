import { NextResponse } from "next/server";
import { fetchUsdRates } from "@/lib/fx";

export const runtime = "nodejs";
export const revalidate = 21600;

export async function GET() {
  const snapshot = await fetchUsdRates();
  return NextResponse.json(snapshot, {
    headers: {
      "Cache-Control": "public, max-age=21600, stale-while-revalidate=86400",
    },
  });
}
