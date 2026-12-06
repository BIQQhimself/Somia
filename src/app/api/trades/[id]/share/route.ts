import { NextResponse } from "next/server";
import { currentUser, isSameOrigin, rateLimit } from "@/lib/auth";
import { getPlatformSettings, getTradeById } from "@/lib/db";
import { publicOrigin } from "@/lib/public-origin";
import { sharePathFor } from "@/lib/share";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!getPlatformSettings().shareEnabled) {
    return NextResponse.json(
      { error: "sharing_disabled", message: "Result sharing is paused right now." },
      { status: 403 }
    );
  }

  const limit = rateLimit(`share:${user.id}`, 30, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "rate_limited", message: "Too many share links. Try again in a minute." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const trade = getTradeById(id);
  if (!trade || trade.user_id !== user.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (!trade.closed_at || !trade.outcome || !trade.exit_price) {
    return NextResponse.json(
      { error: "trade_open", message: "Wait for the trade to close before sharing it." },
      { status: 409 }
    );
  }

  const path = sharePathFor(trade.id);
  return NextResponse.json(
    { ok: true, path, url: `${publicOrigin(request)}${path}` },
    { headers: { "Cache-Control": "no-store" } }
  );
}
