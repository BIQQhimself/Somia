import { NextResponse } from "next/server";
import { SUPPORTED_SYMBOLS, marketFeed } from "@/lib/market";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const symbol = new URL(request.url).searchParams.get("symbol") ?? "R_100";
  if (!SUPPORTED_SYMBOLS.includes(symbol)) {
    return NextResponse.json({ error: "Unknown symbol" }, { status: 400 });
  }
  const feed = marketFeed();
  return NextResponse.json(
    {
      symbol,
      source: feed.status().source,
      ticks: feed.snapshot(symbol, 360),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
