import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getAccount, getRun, listOpenTradesForRun, listTradesForRun } from "@/lib/db";
import { getBot } from "@/lib/bots";
import { guardState } from "@/lib/gamification";
import { ensureEngine } from "@/lib/engine";
import { marketFeed } from "@/lib/market";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  ensureEngine();
  const { id } = await context.params;
  const run = getRun(id, user.id);
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const bot = getBot(run.bot_slug);
  if (!bot) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const open = listOpenTradesForRun(run.id)[0] ?? null;
  const account = getAccount(user.id);
  const tick = marketFeed().last(bot.symbol);

  return NextResponse.json(
    {
      run: {
        id: run.id,
        botSlug: run.bot_slug,
        status: run.status,
        riskTier: run.risk_tier,
        stake: run.stake,
        pnl: run.pnl,
        wins: run.wins,
        losses: run.losses,
        trades: run.trades,
        winRate: run.wins + run.losses ? Math.round((run.wins / (run.wins + run.losses)) * 1000) / 10 : 0,
        peakPnl: run.peak_pnl,
        maxDrawdown: run.max_drawdown,
        riskLevel: run.risk_level,
        guard: guardState(run),
        equity: JSON.parse(run.equity || "[]"),
        startedAt: run.started_at,
        lastTradeAt: run.last_trade_at,
        nextTradeIn: Math.max(0, Math.round((run.next_trade_at - Date.now()) / 1000)),
        openTrade: open
          ? {
              direction: open.direction,
              stake: open.stake,
              entryPrice: open.entry_price,
              closesAt: open.closes_at,
              closesIn: Math.max(0, Math.round((open.closes_at - Date.now()) / 1000)),
              reason: open.entry_reason,
              quality: Math.round(open.signal_quality ?? 0),
              partial: (open.partial_pnl ?? 0) > 0,
              partialReason: open.partial_reason,
            }
          : null,
      },
      bot,
      currency: account?.currency ?? "USD",
      trades: listTradesForRun(run.id, 40).map((trade) => ({
        id: trade.id,
        direction: trade.direction,
        stake: trade.stake,
        entryPrice: trade.entry_price,
        exitPrice: trade.exit_price,
        outcome: trade.outcome,
        pnl: trade.pnl,
        digit: trade.digit,
        entryReason: trade.entry_reason,
        exitReason: trade.exit_reason,
        signalQuality: Math.round(trade.signal_quality ?? 0),
        partialPnl: trade.partial_pnl ?? 0,
        remainingStake: trade.remaining_stake,
        openedAt: trade.opened_at,
        closedAt: trade.closed_at,
      })),
      quote: tick,
      feed: marketFeed().status(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
