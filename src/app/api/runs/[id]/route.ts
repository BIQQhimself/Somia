import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import {
  getAccount,
  getRun,
  getRunRiskSettings,
  listOpenTradesForRun,
  listTradesForRun,
  saveRunRiskSettings,
  updateRun,
} from "@/lib/db";
import { getDerivTradingAccount } from "@/lib/deriv/store";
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
  const derivAccount = run.deriv_account_id
    ? getDerivTradingAccount(user.id, run.deriv_account_id)
    : null;
  const tick = marketFeed().last(bot.symbol);
  const lastClosed = listTradesForRun(run.id, 20).find(
    (trade) => trade.outcome && trade.closed_at
  );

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
        lastTrade:
          lastClosed && lastClosed.closed_at
            ? {
                outcome: lastClosed.outcome as "win" | "loss",
                pnl: Math.round(lastClosed.pnl * 100) / 100,
                closedAt: lastClosed.closed_at,
              }
            : null,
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
      currency: derivAccount?.currency ?? account?.currency ?? "USD",
      settings: getRunRiskSettings(run.id, user.id),
      trades: listTradesForRun(run.id, 40).map((trade) => ({
        id: trade.id,
        botSlug: run.bot_slug,
        botName: bot.name,
        symbol: trade.symbol,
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
        broker: trade.broker,
        accountId: trade.account_id,
        contractId: trade.contract_id,
        marketLabel: trade.market_label,
        contractType: trade.contract_type,
        expectedWinProb: trade.expected_win_prob,
        expectedPayout: trade.expected_payout,
        expectedEv: trade.expected_ev,
        actualEv: trade.actual_ev,
        environment: trade.environment,
        comboKey: trade.combo_key,
        openedAt: trade.opened_at,
        closesAt: trade.closes_at,
        closedAt: trade.closed_at,
      })),
      quote: tick,
      feed: marketFeed().status(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

const settingsSchema = z.object({
  stakeMode: z.enum(["fixed", "percent"]).optional(),
  stakeValue: z.number().positive().optional(),
  dailyLossLimitPct: z.number().positive().optional(),
  maxStakePerTrade: z.number().positive().optional(),
  maxConcurrentTrades: z.number().int().positive().optional(),
  maxExposurePct: z.number().positive().optional(),
  minPayout: z.number().positive().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const run = getRun(id, user.id);
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = settingsSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_settings" }, { status: 400 });
  const settings = saveRunRiskSettings(run.id, user.id, parsed.data);
  const stake = settings.stakeMode === "percent" ? run.stake : settings.stakeValue;
  updateRun(run.id, { stake });
  return NextResponse.json({ ok: true, settings });
}
