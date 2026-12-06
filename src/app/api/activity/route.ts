import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { listRecentTrades, listRuns } from "@/lib/db";
import { getBot } from "@/lib/bots";
import { buildDerivDTO } from "@/lib/deriv/dto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const deriv = buildDerivDTO(user.id);
  const activeDeriv = deriv.accounts.find((item) => item.accountId === deriv.activeAccountId) ?? null;
  const derivConnected = deriv.status === "connected" && Boolean(activeDeriv);
  const allTrades = listRecentTrades(user.id, 500);
  const trades = derivConnected
    ? allTrades.filter(
        (trade) =>
          trade.broker === "deriv" &&
          (!activeDeriv || trade.account_id === activeDeriv.accountId)
      )
    : allTrades.filter((trade) => trade.broker !== "deriv");
  const runs = listRuns(user.id).filter((run) =>
    derivConnected
      ? run.execution_mode === "deriv" &&
        (!activeDeriv || run.deriv_account_id === activeDeriv.accountId)
      : run.execution_mode !== "deriv"
  );
  const runMap = new Map(runs.map((run) => [run.id, run]));

  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const today = trades.filter((trade) => (trade.closed_at ?? 0) >= dayStart.getTime());

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const next = date.getTime() + 86_400_000;
    const dayTrades = trades.filter(
      (trade) => (trade.closed_at ?? 0) >= date.getTime() && (trade.closed_at ?? 0) < next
    );
    return {
      key: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 1),
      pnl: Math.round(dayTrades.reduce((sum, trade) => sum + trade.pnl, 0) * 100) / 100,
      trades: dayTrades.length,
    };
  });

  const wins = today.filter((trade) => trade.outcome === "win").length;
  const best = days.reduce((top, day) => (day.pnl > top.pnl ? day : top), days[0]);

  return NextResponse.json(
    {
      trades: trades.map((trade) => {
        const run = runMap.get(trade.run_id);
        const bot = run ? getBot(run.bot_slug) : undefined;
        return {
          id: trade.id,
          botSlug: bot?.slug ?? "bot",
          botName: bot?.name ?? "Bot",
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
          durationSec: trade.duration_sec,
          openedAt: trade.opened_at,
          closesAt: trade.closes_at,
          closedAt: trade.closed_at,
        };
      }),
      stats: {
        todayPnl: Math.round(today.reduce((sum, trade) => sum + trade.pnl, 0) * 100) / 100,
        todayTrades: today.length,
        todayWins: wins,
        todayWinRate: today.length ? Math.round((wins / today.length) * 1000) / 10 : 0,
        bestDay: best,
        activeBots: runs.filter((run) => run.status === "running").length,
      },
      days,
      dataSource: derivConnected ? "deriv" : "simulated",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
