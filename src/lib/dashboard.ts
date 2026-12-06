import "server-only";
import {
  getAccount,
  getPlatformSettings,
  getProfile,
  getRiskSettings,
  getRunRiskSettings,
  listNotifications,
  listOpenTradesForRun,
  listRecentTrades,
  listRuns,
  unreadNotificationCount,
  type NotificationRow,
} from "./db";
import { toAccountDTO } from "./account";
import { ensureEngine } from "./engine";
import { marketFeed } from "./market";
import { getBot } from "./bots";
import { guardState } from "./gamification";
import { todayKey } from "./utils";
import { buildDerivDTO } from "./deriv/dto";
import { getDerivTradingAccount } from "./deriv/store";

export type EquityPoint = { t: number; v: number };

function parseEquity(raw: string): EquityPoint[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function downsample(points: EquityPoint[], max = 80) {
  if (points.length <= max) return points;
  const step = points.length / max;
  return Array.from({ length: max }, (_, index) => points[Math.floor(index * step)]);
}

function buildPortfolioCurve(
  trades: { closed_at: number | null; pnl: number }[],
  startingBalance: number
) {
  const ordered = trades
    .filter((trade) => trade.closed_at)
    .sort((a, b) => (a.closed_at ?? 0) - (b.closed_at ?? 0));
  if (!ordered.length) return [];
  const now = Date.now();
  const points: EquityPoint[] = [
    { t: (ordered[0].closed_at ?? now) - 60_000, v: startingBalance },
  ];
  let running = startingBalance;
  for (const trade of ordered) {
    running += trade.pnl;
    points.push({ t: trade.closed_at ?? now, v: Math.round(running * 100) / 100 });
  }
  return downsample(points, 90);
}

export function buildDashboard(user: { id: string; name: string; email: string }) {
  ensureEngine();
  const profile = getProfile(user.id);
  const account = getAccount(user.id);
  const runs = listRuns(user.id);
  const trades = listRecentTrades(user.id, 400);
  const notifications = listNotifications(user.id, 24);
  const platformSettings = getPlatformSettings();

  const startingBalance = profile?.starting_balance ?? 1000;
  const deriv = buildDerivDTO(user.id);
  const activeDeriv = deriv.accounts.find((item) => item.accountId === deriv.activeAccountId) ?? null;
  const derivConnected = deriv.status === "connected" && Boolean(activeDeriv);
  const scopedDeriv = derivConnected ? activeDeriv : null;
  const scopedRuns = derivConnected
    ? runs.filter(
        (run) =>
          run.execution_mode === "deriv" &&
          (!activeDeriv || run.deriv_account_id === activeDeriv.accountId)
      )
    : runs.filter((run) => run.execution_mode !== "deriv");
  const scopedTrades = derivConnected
    ? trades.filter(
        (trade) =>
          trade.broker === "deriv" &&
          (!activeDeriv || trade.account_id === activeDeriv.accountId)
      )
    : trades.filter((trade) => trade.broker !== "deriv");
  const activeRuns = scopedRuns.filter((run) => run.status === "running");
  const scopedRunIds = new Set(scopedRuns.map((run) => run.id));
  const visibleNotifications = derivConnected
    ? notifications.filter((notification) => {
        const meta = JSON.parse(notification.meta || "{}") as {
          seeded?: boolean;
          runId?: string;
          source?: "simulated" | "deriv";
        };
        if (meta.seeded) return false;
        if (meta.source === "simulated") return false;
        if (
          !meta.source &&
          !meta.runId &&
          (notification.kind === "badge" ||
            notification.kind === "streak" ||
            notification.kind === "risk")
        ) {
          return false;
        }
        if (meta.runId && !scopedRunIds.has(meta.runId)) return false;
        return true;
      })
    : notifications;
  const scopedBadges = JSON.parse(
    (derivConnected ? profile?.deriv_badges : profile?.badges) || "[]"
  ) as string[];
  const scopedStreak = derivConnected ? profile?.deriv_streak ?? 0 : profile?.streak ?? 0;
  const scopedLongestStreak = derivConnected
    ? profile?.deriv_longest_streak ?? 0
    : profile?.longest_streak ?? 0;
  const scopedTotalPnl = Math.round(scopedTrades.reduce((sum, trade) => sum + trade.pnl, 0) * 100) / 100;
  const totalPnl = scopedTotalPnl;
  const scopedStartingBalance = scopedDeriv
    ? Math.round((scopedDeriv.balance - scopedTotalPnl) * 100) / 100
    : startingBalance;
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const todayTrades = scopedTrades.filter((trade) => (trade.closed_at ?? 0) >= dayStart.getTime());
  const todayPnl =
    Math.round(todayTrades.reduce((sum, trade) => sum + trade.pnl, 0) * 100) / 100;
  const weekStart = Date.now() - 7 * 86_400_000;
  const weekTrades = scopedTrades.filter((trade) => (trade.closed_at ?? 0) >= weekStart);
  const weekWins = weekTrades.filter((trade) => trade.outcome === "win").length;

  const quotes: Record<string, { quote: number; epoch: number; digit: number; source: string }> = {};
  for (const run of activeRuns) {
    const open = listOpenTradesForRun(run.id)[0];
    const last = trades.find((trade) => trade.run_id === run.id);
    const symbol = open?.symbol ?? last?.symbol ?? getBot(run.bot_slug)?.symbol;
    if (!symbol || quotes[symbol]) continue;
    const tick = marketFeed().last(symbol);
    if (tick) quotes[symbol] = { ...tick, source: marketFeed().status().source };
  }

  return {
    user: { id: user.id, name: user.name, email: user.email },
    profile: {
      onboarded: Boolean(profile?.onboarded),
      experience: profile?.experience ?? null,
      goal: profile?.goal ?? null,
      riskComfort: profile?.risk_comfort ?? null,
      capital: scopedDeriv ? scopedDeriv.balance : profile?.capital ?? startingBalance,
      startingBalance: derivConnected ? scopedStartingBalance : startingBalance,
      streak: scopedStreak,
      longestStreak: scopedLongestStreak,
      badges: scopedBadges,
      notifyPush: Boolean(profile?.notify_push),
      riskSettings: getRiskSettings(user.id),
    },
    account: derivConnected ? null : account ? toAccountDTO(account) : null,
    deriv,
    dataSource: derivConnected ? ("deriv" as const) : ("simulated" as const),
    stats: {
      balance: scopedDeriv ? scopedDeriv.balance : Math.round((startingBalance + totalPnl) * 100) / 100,
      startingBalance: scopedStartingBalance,
      totalPnl,
      todayPnl,
      todayTrades: todayTrades.length,
      totalTrades: scopedTrades.length,
      winRate: weekTrades.length ? Math.round((weekWins / weekTrades.length) * 1000) / 10 : 0,
      weekTrades: weekTrades.length,
      activeCount: activeRuns.length,
      streak: scopedStreak,
    },
    equity: buildPortfolioCurve(scopedTrades, scopedStartingBalance),
    runs: scopedRuns.map((run) => {
      const bot = getBot(run.bot_slug);
      const equity = parseEquity(run.equity);
      const openTrade = run.status === "running" ? listOpenTradesForRun(run.id)[0] ?? null : null;
      const lastTrade = scopedTrades.find((trade) => trade.run_id === run.id);
      const wins = run.wins;
      const losses = run.losses;
      return {
        id: run.id,
        botSlug: run.bot_slug,
        status: run.status,
        riskTier: run.risk_tier,
        minPayout: getRunRiskSettings(run.id, user.id).minPayout,
        executionMode: run.execution_mode,
        derivAccountId: run.deriv_account_id,
        derivAccountType: run.deriv_account_id
          ? getDerivTradingAccount(user.id, run.deriv_account_id)?.account_type ?? null
          : null,
        stake: run.stake,
        pnl: Math.round(run.pnl * 100) / 100,
        wins,
        losses,
        trades: run.trades,
        winRate: wins + losses ? Math.round((wins / (wins + losses)) * 1000) / 10 : 0,
        peakPnl: run.peak_pnl,
        maxDrawdown: run.max_drawdown,
        riskLevel: run.risk_level,
        guard: guardState(run),
        equity: equity.length ? equity : [{ t: run.started_at, v: 0 }],
        startedAt: run.started_at,
        lastTradeAt: run.last_trade_at,
        lastTrade:
          lastTrade && lastTrade.closed_at && lastTrade.outcome
            ? {
                outcome: lastTrade.outcome as "win" | "loss",
                pnl: Math.round(lastTrade.pnl * 100) / 100,
                closedAt: lastTrade.closed_at,
              }
            : null,
        nextTradeIn: Math.max(0, Math.round((run.next_trade_at - Date.now()) / 1000)),
        symbol: openTrade?.symbol ?? lastTrade?.symbol ?? bot?.symbol ?? "",
        marketLabel:
          openTrade?.market_label ?? lastTrade?.market_label ?? bot?.symbolLabel ?? "",
        contractType: openTrade?.contract_type ?? lastTrade?.contract_type ?? null,
        quote: (() => {
          const symbol = openTrade?.symbol ?? lastTrade?.symbol ?? bot?.symbol;
          return symbol ? quotes[symbol] ?? null : null;
        })(),
        openTrade: openTrade
          ? {
              direction: openTrade.direction,
              stake: openTrade.stake,
              entryPrice: openTrade.entry_price,
              closesAt: openTrade.closes_at,
              closesIn: Math.max(0, Math.round((openTrade.closes_at - Date.now()) / 1000)),
              reason: openTrade.entry_reason,
              quality: Math.round(openTrade.signal_quality ?? 0),
              partial: (openTrade.partial_pnl ?? 0) > 0,
              partialReason: openTrade.partial_reason,
            }
          : null,
        openTradeDetail: openTrade
          ? {
              id: openTrade.id,
              botSlug: bot?.slug ?? run.bot_slug,
              botName: bot?.name ?? run.bot_slug,
              symbol: openTrade.symbol,
              direction: openTrade.direction,
              stake: openTrade.stake,
              entryPrice: openTrade.entry_price,
              exitPrice: openTrade.exit_price,
              outcome: openTrade.outcome,
              pnl: openTrade.pnl,
              digit: openTrade.digit,
              entryReason: openTrade.entry_reason,
              exitReason: openTrade.exit_reason,
              signalQuality: Math.round(openTrade.signal_quality ?? 0),
              partialPnl: openTrade.partial_pnl ?? 0,
              remainingStake: openTrade.remaining_stake,
              broker: openTrade.broker,
              accountId: openTrade.account_id,
              contractId: openTrade.contract_id,
              marketLabel: openTrade.market_label,
              contractType: openTrade.contract_type,
              expectedWinProb: openTrade.expected_win_prob,
              expectedPayout: openTrade.expected_payout,
              expectedEv: openTrade.expected_ev,
              actualEv: openTrade.actual_ev,
              environment: openTrade.environment,
              comboKey: openTrade.combo_key,
              durationSec: openTrade.duration_sec,
              openedAt: openTrade.opened_at,
              closesAt: openTrade.closes_at,
              closedAt: openTrade.closed_at,
            }
          : null,
      };
    }),
    recentTrades: scopedTrades.slice(0, 8).map((trade) => {
      const bot = getBot(trade.run_id ? runs.find((run) => run.id === trade.run_id)?.bot_slug ?? "" : "");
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
    notifications: visibleNotifications.map((notification: NotificationRow) => ({
      ...notification,
      meta: JSON.parse(notification.meta || "{}"),
      read: Boolean(notification.read),
    })),
    unread: derivConnected
      ? visibleNotifications.filter((notification) => !notification.read).length
      : unreadNotificationCount(user.id),
    platform: {
      maintenanceMode: platformSettings.maintenanceMode,
      maintenanceMessage: platformSettings.maintenanceMessage,
      maxBots: platformSettings.maxBotsPerUser,
      shareEnabled: platformSettings.shareEnabled,
    },
    feed: marketFeed().status(),
    serverDay: todayKey(),
    now: Date.now(),
  };
}

export type DashboardData = ReturnType<typeof buildDashboard>;
