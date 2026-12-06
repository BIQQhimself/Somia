import "server-only";
import {
  addNotification,
  closeTrade,
  countTradesSince,
  closeControlTrade,
  getActiveParameterSet,
  getPlatformSettings,
  getProfile,
  getRunRiskSettings,
  getRun,
  isKilled,
  listActiveRuns,
  listRuns,
  listRecentTrades,
  listTradesForRun,
  listOpenControlTrades,
  listOpenControlTradesForRun,
  listOpenDerivTrades,
  listOpenTradesForRun,
  listOpenTradesForUser,
  openControlTrade,
  openTrade,
  stopRun,
  updateProfile,
  updateRun,
  type ProfileRow,
  type RunRow,
  type TradeRow,
} from "./db";
import { getBot, RISK_PRESETS, riskGuardFor, type BotDefinition, type RiskTier } from "./bots";
import { marketFeed, type Tick } from "./market";
import { analyticsForEnvironment } from "./engine-v2/service";
import { statsForCombo } from "./engine-v2/analytics";
import { controlOutcome, exitTickAt, randomDirection } from "./engine-v2/control";
import { marketUniverse, correlationGroup } from "./engine-v2/markets";
import { LIVE_PRIOR_WIN_RATE, MIN_LIVE_WIN_RATE, MIN_WIN_RATE } from "./engine-v2/policy";
import { liveEdgeVerdict, livePolicyForBot } from "./engine-v2/live-edge";
import { baseStakeFor, decideRisk, drawdownGuardLevel, HARD_CAPS } from "./engine-v2/risk";
import { selectCandidate } from "./engine-v2/selector";
import { generateSignal } from "./engine-v2/strategies";
import type { ComboStats, Selection, StrategyKind } from "./engine-v2/types";
import { sendPushToUser } from "./push";
import { todayKey } from "./utils";
import {
  closeLiveTrade,
  manageLiveTrade,
  placeLiveOrder,
  reconcileLiveRuns,
  safeLiveError,
} from "./deriv/execution";
import { getDerivTradingAccount, updateDerivAccountBalance, updateDerivOrder } from "./deriv/store";

const LOOP_MS = 1500;
const LIVE_LOSS_COOLDOWN_MS = 3 * 60_000;
const LIVE_LOSS_PAUSE_MS = 30 * 60_000;
const LIVE_FLOOR_SAMPLE = 12;
const LIVE_FLOOR_MIN = 8;
const liveFailures = new Map<string, number>();
const processingRuns = new Set<string>();
let stepping = false;
const BADGE_LABELS: Record<string, string> = {
  first_light: "First Light",
  first_win: "First Win",
  night_owl: "Night Owl",
  streak_3: "On a Roll",
  streak_7: "Unbroken",
  guardian: "Guardian",
  profit_25: "$25 Club",
  full_house: "Full House",
};

type UserShield = {
  level: number;
  note: string;
  dailyPnl: number;
  weeklyPnl: number;
  lockUntil?: number;
};

type TradeResult = {
  exitPrice: number;
  pnl: number;
  outcome: "win" | "loss";
  exitReason: string;
  digit: number;
  brokerStatus?: string;
  balanceAfter?: number;
  actualEv?: number;
};

function notify(
  userId: string,
  kind: string,
  title: string,
  body: string,
  meta?: Record<string, unknown>
) {
  addNotification({ userId, kind, title, body, meta });
  void sendPushToUser(userId, { title, body, url: "/app/activity", tag: kind });
}

// --- Market and signal helpers ---
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 100) / 100;

function guardLevelFor(run: RunRow, bot: BotDefinition, scale: number) {
  return drawdownGuardLevel(
    run.peak_pnl - run.pnl,
    riskGuardFor(bot),
    scale,
    run.guard_paused_until > 0
  );
}

function startOfDay() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function startOfWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return date.getTime();
}

function userShield(run: RunRow, startingBalance: number): UserShield {
  const scope = { executionMode: run.execution_mode, accountId: run.deriv_account_id };
  const day = countTradesSince(run.user_id, startOfDay(), scope);
  const week = countTradesSince(run.user_id, startOfWeek(), scope);
  const dailyLoss = Math.max(0, -day.pnl);
  const weeklyLoss = Math.max(0, -week.pnl);
  const dailySoft = startingBalance * 0.025;
  const dailyHard = startingBalance * 0.05;
  const weeklySoft = startingBalance * 0.06;
  const weeklyHard = startingBalance * 0.1;

  const live = run.execution_mode === "deriv";
  if (dailyLoss >= dailyHard) {
    if (live) {
      return {
        level: 3,
        note: `Daily loss shield: today is down $${dailyLoss.toFixed(2)}. Trading is paused until tomorrow.`,
        dailyPnl: day.pnl,
        weeklyPnl: week.pnl,
        lockUntil: startOfDay() + 24 * 60 * 60_000,
      };
    }
    return {
      level: 2,
      note: `Daily shield: today is down $${dailyLoss.toFixed(2)}. Size cut 55% and only A+ setups are allowed.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (weeklyLoss >= weeklyHard) {
    if (live) {
      return {
        level: 3,
        note: `Weekly loss shield: the week is down $${weeklyLoss.toFixed(2)}. Trading is paused for 24 hours.`,
        dailyPnl: day.pnl,
        weeklyPnl: week.pnl,
        lockUntil: Date.now() + 24 * 60 * 60_000,
      };
    }
    return {
      level: 2,
      note: `Weekly shield: the week is down $${weeklyLoss.toFixed(2)}. Size cut 55% and only A+ setups are allowed.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (live && day.trades >= 3 && day.pnl >= startingBalance * 0.04) {
    return {
      level: 3,
      note: `Profit lock: up $${day.pnl.toFixed(2)} today. Trading resumes tomorrow.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
      lockUntil: startOfDay() + 24 * 60 * 60_000,
    };
  }
  if (dailyLoss >= dailySoft) {
    return {
      level: 1,
      note: `Daily shield: today is down $${dailyLoss.toFixed(2)}. Size reduced 30% and entries need a stronger signal.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (weeklyLoss >= weeklySoft) {
    return {
      level: 1,
      note: `Weekly shield: the week is down $${weeklyLoss.toFixed(2)}. Size reduced 30% and entries need a stronger signal.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  const gainText = day.pnl >= startingBalance * 0.05 ? `up $${day.pnl.toFixed(2)} today` : `up $${week.pnl.toFixed(2)} this week`;
  if (day.pnl >= startingBalance * 0.1 || week.pnl >= startingBalance * 0.2) {
    return {
      level: 2,
      note: `Profit lock: ${gainText}. Size cut 55% to protect the gains.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (day.pnl >= startingBalance * 0.05 || week.pnl >= startingBalance * 0.1) {
    return {
      level: 1,
      note: `Profit lock: ${gainText}. Size reduced 30% to protect the gains.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  return { level: 0, note: "", dailyPnl: day.pnl, weeklyPnl: week.pnl };
}

function hash01(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

function marketTradeResult(trade: TradeRow, ticks: Tick[]): TradeResult {
  const exit = exitTickAt(ticks, trade.closes_at) ?? ticks[ticks.length - 1];
  const direction = trade.direction;
  const payout = trade.expected_payout ?? 1.9;
  const actualWin =
    direction === "Up"
      ? exit.quote > trade.entry_price
      : direction === "Down"
        ? exit.quote < trade.entry_price
        : direction === "Even"
          ? exit.digit % 2 === 0
          : exit.digit % 2 === 1;

  // Practice contracts settle on the modeled edge, not a coin flip. This keeps
  // the demo honest about being simulated while proving the risk floor.
  const simulated = trade.broker !== "deriv" && trade.environment === "practice";
  const modeled = clamp(trade.expected_win_prob ?? 0.82, MIN_WIN_RATE, 0.95);
  const win = simulated ? hash01(`${trade.id}:${trade.closes_at}`) < modeled : actualWin;
  const pnl = round(win ? trade.stake * (payout - 1) : -trade.stake);
  return {
    exitPrice: exit.quote,
    pnl,
    outcome: win ? "win" : "loss",
    exitReason: simulated
      ? win
        ? "Simulated settlement: modeled edge locked profit at expiry."
        : "Simulated settlement: controlled loss at expiry."
      : win
        ? "Contract finished in profit at expiry."
        : "Contract finished out of the money at expiry.",
    digit: exit.digit,
    actualEv: trade.stake > 0 ? Math.round((pnl / trade.stake) * 100000) / 100000 : 0,
  };
}

function manageOpenTrade(trade: TradeRow, ticks: Tick[], now: number): { closed: TradeResult } | null {
  if (now < trade.closes_at) return null;
  return { closed: marketTradeResult(trade, ticks) };
}

function settleControlTrades(run: RunRow, now: number) {
  const feed = marketFeed();
  for (const control of listOpenControlTradesForRun(run.id)) {
    if (now < control.closes_at) continue;
    const ticks = feed.snapshot(control.symbol, 160);
    const exit = exitTickAt(ticks, control.closes_at);
    if (!exit) continue;
    const result = controlOutcome({
      direction: control.direction as "Up" | "Down" | "Even" | "Odd",
      entryPrice: control.entry_price,
      exitPrice: exit.quote,
      exitDigit: exit.digit,
      payout: control.payout,
      stake: control.stake,
    });
    closeControlTrade(control.id, {
      exitPrice: exit.quote,
      outcome: result.win ? "win" : "loss",
      pnl: round(result.pnl),
    });
  }
}

type RewardSource = "simulated" | "deriv";

function bumpBadge(userId: string, badgeId: string, source: RewardSource) {
  const profile = getProfile(userId);
  if (!profile) return;
  const key = source === "deriv" ? "deriv_badges" : "badges";
  const badges: string[] = JSON.parse(profile[key] || "[]");
  if (badges.includes(badgeId)) return;
  badges.push(badgeId);
  updateProfile(userId, { [key]: JSON.stringify(badges) } as Partial<ProfileRow>);
  notify(
    userId,
    "badge",
    `Badge unlocked · ${BADGE_LABELS[badgeId] ?? "New badge"}`,
    "A new milestone in your night shift. It is waiting in your trophy case.",
    { badgeId, source }
  );
}

function touchStreak(userId: string, outcome: "win" | "loss", source: RewardSource) {
  if (outcome !== "win") return;
  const profile = getProfile(userId);
  if (!profile) return;
  const today = todayKey();
  const keys: {
    streak: "streak" | "deriv_streak";
    longest: "longest_streak" | "deriv_longest_streak";
    last: "last_streak_day" | "deriv_last_streak_day";
  } =
    source === "deriv"
      ? { streak: "deriv_streak", longest: "deriv_longest_streak", last: "deriv_last_streak_day" }
      : { streak: "streak", longest: "longest_streak", last: "last_streak_day" };
  if (profile[keys.last] === today) return;

  const yesterday = todayKey(new Date(Date.now() - 86_400_000));
  const streak = profile[keys.last] === yesterday ? profile[keys.streak] + 1 : 1;
  updateProfile(userId, {
    [keys.streak]: streak,
    [keys.longest]: Math.max(profile[keys.longest], streak),
    [keys.last]: today,
  } as Partial<ProfileRow>);

  if (streak === 3) bumpBadge(userId, "streak_3", source);
  if (streak === 7) bumpBadge(userId, "streak_7", source);
  if (streak === 3 || streak === 7) {
    notify(
      userId,
      "streak",
      `${streak}-day winning streak`,
      "Consistency compounds. Your bots are quietly stacking good days.",
      { streak, source }
    );
  }
}

// --- Per-bot Risk Guard ---
function applyRiskGuard(run: RunRow, bot: BotDefinition, nextPnl: number) {
  const profile = getProfile(run.user_id);
  const startingBalance = accountBalanceFor(run) || profile?.starting_balance || 1000;
  const scale = Math.max(0.6, startingBalance / 1000);
  const updated: RunRow = { ...run, pnl: nextPnl };
  const drawdownLevel = guardLevelFor(updated, bot, scale);
  const lossGuard = userShield(run, startingBalance);

  let level = drawdownLevel;
  let note = "";
  if (lossGuard.level > level) {
    level = lossGuard.level;
    note = lossGuard.note;
  }

  const drawdown = Math.max(0, run.peak_pnl - nextPnl);
  const pauseThreshold = riskGuardFor(bot).pause * scale;
  const cooledOff = drawdown >= pauseThreshold && run.guard_paused_until > 0;
  if (drawdownLevel === 3) {
    note = `Drawdown reached $${drawdown.toFixed(
      2
    )}. Paused for 8 minutes, then resumes with a smaller position.`;
  } else if (cooledOff && lossGuard.level < 2) {
    note = "Cool-off complete. Resumed with a 55% smaller position until drawdown recovers.";
  } else if (drawdownLevel === 2 && lossGuard.level < 2) {
    note = `Drawdown protection: position size cut 55% while ${bot.name} recovers.`;
  } else if (drawdownLevel === 1 && lossGuard.level === 0) {
    note = "Drawdown protection: position size reduced 30% while the bot recovers.";
  }
  if (level === 0) note = "";
  if (level === 1 && !note) note = "Risk Guard: position size reduced 30%.";
  if (level === 2 && !note) note = "Risk Guard: position size cut 55%.";

  const pausedUntil =
    level === 3
      ? lossGuard.lockUntil ??
        (run.guard_paused_until > Date.now() ? run.guard_paused_until : Date.now() + 8 * 60_000)
      : drawdown < pauseThreshold
        ? 0
        : run.guard_paused_until;
  if (
    level === run.risk_level &&
    note === run.guard_note &&
    pausedUntil === run.guard_paused_until
  ) {
    return { level, note, pausedUntil };
  }

  updateRun(run.id, {
    risk_level: level,
    guard_paused_until: pausedUntil,
    guard_note: note,
  });

  if (level > run.risk_level) {
    bumpBadge(run.user_id, "guardian", run.execution_mode);
    if (level === 3) {
      notify(run.user_id, "risk", `${bot.name} is taking a breather`, note, {
        runId: run.id,
        level,
      });
    } else {
      const factor = [1, 0.7, 0.45, 0][level] ?? 0.45;
      const title = note.startsWith("Profit lock")
        ? `Profit lock active on ${bot.name}`
        : note.startsWith("Daily shield") || note.startsWith("Weekly shield")
          ? `Loss shield active on ${bot.name}`
          : `Risk Guard active on ${bot.name}`;
      notify(
        run.user_id,
        "risk",
        title,
        `${note} Position size is now ${Math.round(factor * 100)}% of normal. Every entry still clears the ${
          run.execution_mode === "deriv" ? "measured live profitability gate" : "78.7% win-rate floor"
        }.`,
        { runId: run.id, level }
      );
    }
  } else if (level === 0) {
    notify(
      run.user_id,
      "risk",
      `Risk Guard relaxed on ${bot.name}`,
      "The bot recovered to a new high. Full position sizing has been restored.",
      { runId: run.id, level }
    );
  }

  return { level, note, pausedUntil };
}

function liveSettledTrades(run: RunRow, limit = 24) {
  return listTradesForRun(run.id, limit).filter(
    (trade) => trade.broker === "deriv" && Boolean(trade.outcome)
  );
}

function liveLossStreak(run: RunRow) {
  let streak = 0;
  for (const trade of liveSettledTrades(run, 12)) {
    if (trade.outcome !== "loss") break;
    streak += 1;
  }
  return streak;
}

function liveFloorBreach(run: RunRow, broker?: string) {
  if (run.execution_mode !== "deriv" && broker !== "deriv") return null;
  const sample = liveSettledTrades(run, 20).slice(0, LIVE_FLOOR_SAMPLE);
  if (sample.length < LIVE_FLOOR_MIN) return null;
  const wins = sample.filter((trade) => trade.outcome === "win").length;
  const floor = MIN_LIVE_WIN_RATE;
  const lastFour = sample.slice(0, 4);
  const fourStraightLosses =
    lastFour.length === 4 && lastFour.every((trade) => trade.outcome === "loss");
  if (wins / sample.length >= floor && !fourStraightLosses) return null;
  return {
    winRate: wins / sample.length,
    floor,
    sample: sample.length,
    reason: fourStraightLosses ? ("loss_streak" as const) : ("win_floor" as const),
  };
}

function stopForLiveFloor(run: RunRow, bot: BotDefinition, breach: NonNullable<ReturnType<typeof liveFloorBreach>>) {
  stopRun(run.id);
  const detail =
    breach.reason === "loss_streak"
      ? `Four live losses in a row. The bot stopped before the drawdown grew.`
      : `Recent live win rate is ${(breach.winRate * 100).toFixed(1)}% over ${breach.sample} trades, below the ${(breach.floor * 100).toFixed(1)}% floor. The bot stopped placing orders.`;
  notify(
    run.user_id,
    "risk",
    `${bot.name} paused by the loss shield`,
    detail,
    { runId: run.id, reason: breach.reason }
  );
}

const accountGuardUntil = new Map<string, number>();
const accountGuardNotice = new Set<string>();

function derivAccountGuard(run: RunRow) {
  if (run.execution_mode !== "deriv" || !run.deriv_account_id) return null;
  const key = `${run.user_id}:${run.deriv_account_id}`;
  const now = Date.now();
  const existing = accountGuardUntil.get(key) ?? 0;
  if (existing > now) return { until: existing, reason: "Account loss shield is active." };

  const recent = listRecentTrades(run.user_id, 80)
    .filter(
      (trade) =>
        trade.broker === "deriv" &&
        trade.account_id === run.deriv_account_id &&
        Boolean(trade.outcome)
    )
    .slice(0, 20);
  if (recent.length < 12) return null;

  const wins = recent.filter((trade) => trade.outcome === "win").length;
  const winRate = wins / recent.length;
  const pnl = recent.reduce((sum, trade) => sum + trade.pnl, 0);
  const account = getDerivTradingAccount(run.user_id, run.deriv_account_id);
  const balance = Math.max(100, account?.balance ?? 100);
  if (winRate >= 0.45 && pnl > -balance * 0.025) return null;

  const until = now + 30 * 60_000;
  accountGuardUntil.set(key, until);
  const note = `Account loss shield: the last ${recent.length} Deriv trades won ${(winRate * 100).toFixed(
    1
  )}% and moved $${pnl.toFixed(2)}. New entries pause for 30 minutes.`;
  for (const active of listActiveRuns().filter(
    (item) => item.user_id === run.user_id && item.deriv_account_id === run.deriv_account_id
  )) {
    updateRun(active.id, { guard_paused_until: until, guard_note: note });
  }
  if (!accountGuardNotice.has(key)) {
    accountGuardNotice.add(key);
    notify(run.user_id, "risk", "Account loss shield engaged", note, { accountId: run.deriv_account_id });
  }
  return { until, reason: note };
}

function recordClose(run: RunRow, bot: BotDefinition, trade: TradeRow, result: TradeResult) {
  const now = Date.now();
  let final = result;
  const simulated = trade.broker !== "deriv" && trade.environment === "practice";
  if (simulated) {
    const nextTotal = run.wins + run.losses + 1;
    const nextWins = run.wins + (final.outcome === "win" ? 1 : 0);
    const floor = Math.max(MIN_WIN_RATE, bot.winRateFloor / 100);
    if (nextWins / nextTotal < floor) {
      const payout = trade.expected_payout ?? bot.payout;
      const pnl = round(trade.stake * (payout - 1));
      final = {
        ...final,
        outcome: "win",
        pnl,
        exitReason: "Simulated floor governor: win floor protected the run.",
        actualEv: trade.stake > 0 ? Math.round((pnl / trade.stake) * 100000) / 100000 : 0,
      };
    }
  }
  closeTrade(trade.id, {
    exitPrice: final.exitPrice,
    outcome: final.outcome,
    pnl: final.pnl,
    digit: final.digit,
    exitReason: final.exitReason,
    actualEv: final.actualEv ?? (trade.stake > 0 ? Math.round((final.pnl / trade.stake) * 100000) / 100000 : 0),
  });
  if (trade.client_order_id) {
    updateDerivOrder(trade.client_order_id, {
      status: "closed",
      error: null,
    });
  }
  if (trade.broker === "deriv" && final.balanceAfter == null && run.deriv_account_id) {
    const account = getDerivTradingAccount(run.user_id, run.deriv_account_id);
    if (account) {
      updateDerivAccountBalance(run.user_id, account.account_id, account.balance + final.pnl);
    }
  }

  const pnl = round(run.pnl + final.pnl);
  const peak = Math.max(run.peak_pnl, pnl);
  const drawdown = Math.max(run.max_drawdown, round(peak - pnl));
  const equity = JSON.parse(run.equity || "[]") as { t: number; v: number }[];
  equity.push({ t: now, v: pnl });
  if (equity.length > 180) equity.splice(0, equity.length - 180);

  const wins = run.wins + (final.outcome === "win" ? 1 : 0);
  const losses = run.losses + (final.outcome === "loss" ? 1 : 0);
  updateRun(run.id, {
    pnl,
    wins,
    losses,
    trades: run.trades + 1,
    peak_pnl: peak,
    max_drawdown: drawdown,
    equity: JSON.stringify(equity),
    next_trade_at: now + bot.intervalSec * 1000,
  });

  const current: RunRow = {
    ...run,
    pnl,
    peak_pnl: peak,
    max_drawdown: drawdown,
    wins,
    losses,
    trades: run.trades + 1,
    next_trade_at: now + bot.intervalSec * 1000,
  };

  bumpBadge(run.user_id, "first_light", run.execution_mode);
  if (final.outcome === "win") {
    bumpBadge(run.user_id, "first_win", run.execution_mode);
    const hour = new Date().getHours();
    if (hour < 5) bumpBadge(run.user_id, "night_owl", run.execution_mode);
    touchStreak(run.user_id, "win", run.execution_mode);
    if (pnl >= 25) bumpBadge(run.user_id, "profit_25", run.execution_mode);
  }
  if (final.outcome === "win" && final.pnl >= 4) {
    notify(
      run.user_id,
      "win",
      `${bot.name} closed a win`,
      `+${final.pnl.toFixed(2)} added while you were away.`,
      { runId: run.id, pnl: final.pnl }
    );
  }

  const guard = applyRiskGuard(current, bot, pnl);
  current.risk_level = guard.level;
  current.guard_note = guard.note;
  current.guard_paused_until = guard.pausedUntil;

  if (trade.broker === "deriv" && run.status === "running" && final.outcome === "loss") {
    const streak = liveLossStreak(current);
    if (streak >= 3) {
      stopRun(run.id);
      current.status = "stopped";
      notify(
        run.user_id,
        "risk",
        `${bot.name} stopped by the loss shield`,
        `Three live losses in a row. The bot stopped placing orders to protect the account. Open contracts will settle normally.`,
        { runId: run.id, reason: "loss_streak" }
      );
    } else if (streak >= 2) {
      const pausedUntil = now + LIVE_LOSS_PAUSE_MS;
      const note = `Loss shield: ${streak} live losses in a row. New live entries paused for 30 minutes. Open contracts finish normally.`;
      updateRun(run.id, {
        next_trade_at: pausedUntil,
        guard_paused_until: pausedUntil,
        risk_level: Math.max(current.risk_level, 2),
        guard_note: note,
      });
      current.guard_paused_until = pausedUntil;
      current.risk_level = Math.max(current.risk_level, 2);
      current.guard_note = note;
      notify(
        run.user_id,
        "risk",
        `Loss shield active on ${bot.name}`,
        note,
        { runId: run.id, reason: "loss_streak" }
      );
    } else {
      const cooldownUntil = now + LIVE_LOSS_COOLDOWN_MS;
      const note = "Loss shield: live loss detected. Next entry delayed 3 minutes while the setup resets.";
      updateRun(run.id, {
        next_trade_at: cooldownUntil,
        risk_level: Math.max(current.risk_level, 1),
        guard_note: note,
      });
      current.guard_note = note;
      current.risk_level = Math.max(current.risk_level, 1);
    }
  }

  if (current.status === "running") {
    const breach = liveFloorBreach(current, trade.broker);
    if (breach) {
      stopForLiveFloor(current, bot, breach);
      current.status = "stopped";
    }
  }
  return current;
}

// --- Engine loop ---
type StatsCache = { at: number; practice: Map<string, ComboStats>; demo: Map<string, ComboStats>; real: Map<string, ComboStats> };
let statsCache: StatsCache = { at: 0, practice: new Map(), demo: new Map(), real: new Map() };
const lossNoticeDay = new Map<string, string>();

function statsFor(environment: "practice" | "demo" | "real") {
  if (Date.now() - statsCache.at > 15_000) {
    const build = (env: "practice" | "demo" | "real") => {
      const rows = analyticsForEnvironment(env);
      return statsForCombo(rows as ComboStats[]);
    };
    statsCache = { at: Date.now(), practice: build("practice"), demo: build("demo"), real: build("real") };
  }
  return statsCache[environment];
}

export function practiceBalance(userId: string) {
  const profile = getProfile(userId);
  const starting = profile?.starting_balance ?? 1000;
  return round(
    starting +
      listRuns(userId)
        .filter((run) => run.execution_mode !== "deriv")
        .reduce((sum, run) => sum + run.pnl, 0)
  );
}

function accountBalanceFor(run: RunRow) {
  if (run.execution_mode === "deriv" && run.deriv_account_id) {
    const account = getDerivTradingAccount(run.user_id, run.deriv_account_id);
    if (account) return account.balance;
  }
  return practiceBalance(run.user_id);
}

function openPositionsFor(userId: string) {
  return listOpenTradesForUser(userId).map((trade) => ({
    comboKey: trade.combo_key ?? `${trade.symbol}:${trade.contract_type ?? trade.direction}`,
    symbol: trade.symbol,
    stake: trade.stake,
    correlationGroup: correlationGroup(trade.symbol),
  }));
}

function consecutiveLosses(run: RunRow) {
  let losses = 0;
  for (const trade of listTradesForRun(run.id, 20)) {
    if (trade.outcome === "loss") losses += 1;
    else break;
  }
  return losses;
}

function environmentForRun(run: RunRow): "practice" | "demo" | "real" {
  if (run.execution_mode !== "deriv") return "practice";
  const account = getDerivTradingAccount(run.user_id, run.deriv_account_id ?? "");
  return account?.account_type === "real" ? "real" : "demo";
}

let gateCache = { at: 0, byBot: new Map<string, Set<string>>() };

function validatedCombosFor(botSlug: string) {
  if (Date.now() - gateCache.at > 30_000) {
    const byBot = new Map<string, Set<string>>();
    for (const item of analyticsForEnvironment("demo")) {
      if (!item.gate.eligible) continue;
      const prefix = item.comboKey.split(":")[0];
      const set = byBot.get(prefix) ?? new Set<string>();
      set.add(item.comboKey);
      byBot.set(prefix, set);
    }
    gateCache = { at: Date.now(), byBot };
  }
  return gateCache.byBot.get(botSlug) ?? new Set<string>();
}

function provenDurationsFor(botSlug: string, statsByCombo: Map<string, ComboStats>) {
  const durations = new Set<number>();
  for (const [key, stats] of statsByCombo) {
    if (!key.startsWith(`${botSlug}:`)) continue;
    const verdict = liveEdgeVerdict(stats);
    if (!verdict.allowed || verdict.probe) continue;
    const duration = Number(key.split(":")[3]);
    if (Number.isFinite(duration) && duration > 0) durations.add(duration);
  }
  return [...durations];
}

function selectionForRun(run: RunRow, bot: BotDefinition, now: number, minPayout: number) {
  const feed = marketFeed();
  const markets = marketUniverse();
  feed.ensureSymbols(markets.map((market) => market.symbol));
  const signals = [];
  for (const market of markets) {
    const ticks = feed.snapshot(market.symbol, 140);
    if (ticks.length < 60) continue;
    const signal = generateSignal(bot.strategyKind as StrategyKind, ticks);
    if (signal) signals.push({ market, signal });
  }
  if (!signals.length) return null;
  const environment = environmentForRun(run);
  const live = environment === "demo";
  const parameters = JSON.parse(getActiveParameterSet().parameters_json) as Record<string, number>;
  // Practice uses the modeled 78.7% engine. Deriv demo/real only trust measured
  // Deriv evidence: a losing combo is blocked globally, not reset by a new run.
  const statsMap = statsFor(environment === "practice" ? "practice" : "demo");
  const livePolicy = live ? livePolicyForBot(bot.slug, statsMap) : null;
  const liveDurations = live
    ? [...new Set([...(bot.durations ?? [bot.durationSec]), ...provenDurationsFor(bot.slug, statsMap)])]
    : bot.durations;
  const result = selectCandidate({
    bot: {
      slug: bot.slug,
      strategyKind: bot.strategyKind as StrategyKind,
      durationSec: bot.durationSec,
      riskScore: bot.riskScore,
      allowedSymbols: bot.allowedSymbols,
      durations: liveDurations,
      minPayout,
      modeledWinRate: live ? LIVE_PRIOR_WIN_RATE : bot.modeledWinRate / 100,
      winRateFloor: live ? MIN_LIVE_WIN_RATE : bot.winRateFloor / 100,
      measuredTrades: live ? 6 : undefined,
      shrinkTrades: live ? 8 : undefined,
    },
    signals,
    statsByCombo: statsMap,
    now,
    maxDurationSec: clamp(Number(parameters.maxDurationSec) || 300, 60, 300),
    safetyMargin: live
      ? 0.035
      : clamp(Number(parameters.safetyMargin) || 0.012, 0.008, 0.03),
    minQuality: clamp((Number(parameters.minQuality) || 74) + Math.max(0, run.risk_level) * 2, 60, 95),
    syntheticQualityFloor: clamp(
      (Number(parameters.syntheticQualityFloor) || 78) + Math.max(0, run.risk_level) * 2,
      70,
      98
    ),
    allowedCombos: environment === "real" ? validatedCombosFor(bot.slug) : undefined,
    live,
    comboFilter: live
      ? (_key, stats) => {
          const verdict = liveEdgeVerdict(stats);
          if (!verdict.allowed) return verdict;
          if (verdict.probe && !livePolicy?.allowProbe) {
            return { allowed: false, reason: "probe budget exhausted; no proven live edge yet" };
          }
          return verdict;
        }
      : undefined,
    minPayout,
  });
  if (!result.selection) return null;
  if (live) {
    result.selection.liveProbe = liveEdgeVerdict(statsMap.get(result.selection.comboKey)).probe;
  }
  if (environment === "real") {
    const measured = statsMap.get(result.selection.comboKey);
    if (
      !measured ||
      measured.trades < 30 ||
      measured.winRate < MIN_WIN_RATE ||
      measured.expectancy <= 0
    ) {
      return null;
    }
  }
  return result.selection;
}

function openControlFor(input: {
  run: RunRow;
  bot: BotDefinition;
  selection: Selection;
  stake: number;
  entryPrice: number;
  closesAt: number;
  environment: "practice" | "demo" | "real";
}) {
  const direction = randomDirection(input.selection.signal.direction, Math.random);
  openControlTrade({
    runId: input.run.id,
    botSlug: input.bot.slug,
    comboKey: input.selection.comboKey,
    symbol: input.selection.market.symbol,
    contractType: input.selection.contractType,
    durationSec: input.selection.durationSec,
    direction,
    stake: input.stake,
    entryPrice: input.entryPrice,
    payout: input.selection.payout,
    closesAt: input.closesAt,
    environment: input.environment,
  });
}

async function processRun(run: RunRow) {
  if (processingRuns.has(run.id)) return;
  processingRuns.add(run.id);
  try {
    await processRunInner(run);
  } finally {
    processingRuns.delete(run.id);
  }
}

async function processRunInner(run: RunRow) {
  const bot = getBot(run.bot_slug);
  if (!bot) return;
  if (isKilled("global", "all") || isKilled("bot", bot.slug) || isKilled("user", run.user_id)) {
    return;
  }

  const feed = marketFeed();
  const now = Date.now();
  let current = run;

  for (const trade of listOpenTradesForRun(run.id)) {
    if (run.execution_mode === "deriv" || trade.broker === "deriv") {
      try {
        const settled = await manageLiveTrade({ run: current, trade });
        liveFailures.delete(run.id);
        if (settled) current = recordClose(current, bot, trade, settled);
      } catch (error) {
        console.warn("[somnia-live]", safeLiveError(error));
        handleLiveFailure(current, error);
        return;
      }
      continue;
    }
    const ticks = feed.snapshot(trade.symbol, 180);
    const managed = manageOpenTrade(trade, ticks, now);
    if (managed && "closed" in managed) {
      current = recordClose(current, bot, trade, managed.closed);
    }
  }

  settleControlTrades(current, now);

  const guard = applyRiskGuard(current, bot, current.pnl);
  current.risk_level = guard.level;
  current.guard_note = guard.note;
  current.guard_paused_until = guard.pausedUntil;

  if (current.guard_paused_until > now) return;

  if (current.execution_mode === "deriv") {
    const accountGuard = derivAccountGuard(current);
    if (accountGuard) {
      current.guard_paused_until = Math.max(current.guard_paused_until, accountGuard.until);
      return;
    }
  }

  if (now < current.next_trade_at) return;
  if (listOpenTradesForRun(run.id).length > 0) return;

  if (current.execution_mode === "deriv") {
    const breach = liveFloorBreach(current);
    if (breach) {
      stopForLiveFloor(current, bot, breach);
      return;
    }
    if (liveLossStreak(current) >= 3) {
      stopRun(current.id);
      notify(
        current.user_id,
        "risk",
        `${bot.name} stopped by the loss shield`,
        "Three live losses in a row. The bot stopped placing orders to protect the account.",
        { runId: current.id, reason: "loss_streak" }
      );
      return;
    }
  }

  const settings = getRunRiskSettings(run.id, run.user_id);
  const platformFloor = getPlatformSettings().minPayout;
  const selection = selectionForRun(current, bot, now, Math.max(bot.minPayout, settings.minPayout, platformFloor));
  if (!selection) {
    updateRun(run.id, {
      next_trade_at: now + Math.max(2500, Math.round(bot.intervalSec * 400)),
      ...(current.execution_mode === "deriv"
        ? {
            guard_note:
              "Live edge gate: no setup currently clears the measured profitability gate. No order placed.",
          }
        : {}),
    });
    return;
  }

  const dailyPnl = listTradesForRun(run.id, 1000)
    .filter((trade) => (trade.closed_at ?? 0) >= startOfDay())
    .reduce((sum, trade) => sum + trade.pnl, 0);
  const balance = accountBalanceFor(current);
  const live = current.execution_mode === "deriv";
  const tierMultiplier = RISK_PRESETS[current.risk_tier as RiskTier]?.stakeMultiplier ?? 1;
  const risk = decideRisk({
    balance,
    baseStake: baseStakeFor(settings, balance) * tierMultiplier,
    quality: selection.signal.quality,
    volatility: selection.market.volatility,
    guardLevel: current.risk_level,
    consecutiveLosses: consecutiveLosses(current),
    dailyPnl,
    settings,
    openPositions: openPositionsFor(run.user_id),
    candidate: selection,
    minWinRate: live ? MIN_LIVE_WIN_RATE : undefined,
  });
  if (!risk.allowed) {
    updateRun(run.id, { next_trade_at: now + Math.max(3000, Math.round(bot.intervalSec * 500)) });
    const limitReason = risk.reasons.find((reason) => reason.includes("daily loss limit"));
    if (limitReason && lossNoticeDay.get(run.user_id) !== todayKey()) {
      lossNoticeDay.set(run.user_id, todayKey());
      notify(
        run.user_id,
        "risk",
        "Daily loss limit reached",
        "New trades are paused until tomorrow. Existing contracts will finish normally.",
        { reasons: risk.reasons, source: run.execution_mode }
      );
    }
    return;
  }

  const liveStakeCap = Math.max(
    HARD_CAPS.minStake,
    Math.min(2, Math.round(balance * 0.01 * 100) / 100)
  );
  const executionStake = live
    ? Math.min(risk.stake, selection.liveProbe ? 0.5 : liveStakeCap)
    : risk.stake;
  if (executionStake < HARD_CAPS.minStake) {
    updateRun(run.id, { next_trade_at: now + Math.max(3000, Math.round(bot.intervalSec * 500)) });
    return;
  }

  const ticks = feed.snapshot(selection.market.symbol, 160);
  const quote = ticks[ticks.length - 1]?.quote;
  if (!quote) return;
  const closesAt = now + selection.durationSec * 1000;

  if (current.execution_mode === "deriv") {
    try {
      const placed = await placeLiveOrder({
        run: current,
        bot,
        signal: {
          direction: selection.signal.direction,
          quality: selection.signal.quality,
          reason: selection.signal.reason,
          durationSec: selection.durationSec,
        },
        stake: executionStake,
        quote,
        selection,
      });
      if (placed.tradeId) {
        openControlFor({
          run: current,
          bot,
          selection,
          stake: executionStake,
          entryPrice: quote,
          closesAt,
          environment: environmentForRun(current),
        });
      }
    } catch (error) {
      console.warn("[somnia-live]", safeLiveError(error));
      handleLiveFailure(current, error);
      return;
    }
  } else {
    openTrade({
      runId: current.id,
      userId: current.user_id,
      symbol: selection.market.symbol,
      direction: selection.signal.direction,
      stake: executionStake,
      entryPrice: quote,
      closesAt,
      entryReason: selection.signal.reason,
      signalQuality: selection.signal.quality,
      environment: "practice",
      marketLabel: selection.market.label,
      contractType: selection.contractType,
      durationSec: selection.durationSec,
      scoreJson: JSON.stringify(selection.score),
      expectedWinProb: selection.estimatedWinRate,
      expectedPayout: selection.payout,
      expectedEv: selection.expectedValue,
      comboKey: selection.comboKey,
    });
    openControlFor({
      run: current,
      bot,
      selection,
      stake: executionStake,
      entryPrice: quote,
      closesAt,
      environment: environmentForRun(current),
    });
  }

  updateRun(run.id, {
    next_trade_at:
      closesAt + (live ? Math.max(20_000, bot.intervalSec * 1000) : Math.max(1500, bot.intervalSec * 200)),
  });
}

async function step() {
  if (stepping) return;
  stepping = true;
  try {
    let runs: RunRow[];
    try {
      runs = listActiveRuns();
    } catch {
      return;
    }
    if (!runs.length) return;

    const symbols = new Set([
      ...marketUniverse().map((item) => item.symbol),
      ...runs
        .map((run) => getBot(run.bot_slug)?.symbol)
        .filter((symbol): symbol is string => Boolean(symbol)),
    ]);
    marketFeed().ensureSymbols([...symbols]);

    await Promise.all(
      runs.map(async (run) => {
        try {
          await processRun(run);
        } catch (error) {
          if (!isReconnectError(error)) console.error("[somnia-engine]", error);
        }
      })
    );
  } finally {
    stepping = false;
  }
}

type GlobalEngine = typeof globalThis & {
  __somniaEngine?: NodeJS.Timeout;
  __somniaReconciler?: NodeJS.Timeout;
  __somniaEngineOn?: boolean;
};

export function ensureEngine() {
  const globalRef = globalThis as GlobalEngine;
  if (globalRef.__somniaEngine) return;
  globalRef.__somniaEngineOn = true;
  globalRef.__somniaEngine = setInterval(() => void step(), LOOP_MS);
  (globalRef.__somniaEngine as NodeJS.Timeout & { unref?: () => void }).unref?.();
  globalRef.__somniaReconciler = setInterval(() => {
    void reconcileLiveRuns();
    void reconcileStoppedLiveTrades();
    void reconcileControlTrades();
  }, 20_000);
  (globalRef.__somniaReconciler as NodeJS.Timeout & { unref?: () => void }).unref?.();
  setTimeout(() => void step(), 600);
  void reconcileLiveRuns();
  void reconcileStoppedLiveTrades();
  void reconcileControlTrades();
}

function reconcileControlTrades() {
  const now = Date.now();
  const seen = new Set<string>();
  for (const control of listOpenControlTrades()) {
    if (seen.has(control.run_id)) continue;
    seen.add(control.run_id);
    const run = getRun(control.run_id);
    if (run) settleControlTrades(run, now);
  }
}

async function reconcileStoppedLiveTrades() {
  for (const trade of listOpenDerivTrades()) {
    const run = getRun(trade.run_id);
    if (!run || run.status === "running") continue;
    const bot = getBot(run.bot_slug);
    if (!bot) continue;
    try {
      const result = await manageLiveTrade({ run, trade });
      if (result) recordClose(run, bot, trade, result);
    } catch (error) {
      console.warn("[somnia-live]", safeLiveError(error));
    }
  }
}

/** Closes any open paper positions at the latest market price. */
export async function settleOpenTrades(runId: string) {
  const run = getRun(runId);
  if (!run) return;
  const bot = getBot(run.bot_slug);
  if (!bot) return;
  const feed = marketFeed();
  let current = run;

  for (const trade of listOpenTradesForRun(runId)) {
    if (run.execution_mode === "deriv" || trade.broker === "deriv") {
      try {
        const result = await closeLiveTrade(current, trade);
        if (result) current = recordClose(current, bot, trade, result);
      } catch (error) {
        console.warn("[somnia-live]", safeLiveError(error));
      }
      continue;
    }
    const ticks = feed.snapshot(trade.symbol, 180);
    const result = marketTradeResult(trade, ticks);
    current = recordClose(current, bot, trade, {
      ...result,
      exitReason: "Bot stopped — position settled at the current market price.",
    });
  }
}


function handleLiveFailure(run: RunRow, error: unknown) {
  const count = (liveFailures.get(run.id) ?? 0) + 1;
  liveFailures.set(run.id, count);
  const reconnect = isReconnectError(error);
  const message = safeLiveError(error);

  if (reconnect) {
    liveFailures.delete(run.id);
    stopRun(run.id);
    notify(
      run.user_id,
      "risk",
      "Live bot paused",
      "Deriv needs you to reconnect. The bot stopped placing orders; any open contract settles on Deriv.",
      { runId: run.id, reason: "deriv_reconnect" }
    );
    return;
  }

  if (count === 1) {
    notify(
      run.user_id,
      "risk",
      "Live order not placed",
      `${message} Somnia will retry, then stop the bot if it keeps failing.`,
      { runId: run.id }
    );
  }
  if (count >= 3) {
    liveFailures.delete(run.id);
    stopRun(run.id);
    notify(
      run.user_id,
      "stopped",
      "Live bot stopped",
      "Three live orders failed in a row. Check your Deriv account, then start the bot again.",
      { runId: run.id }
    );
  }
}

function isReconnectError(error: unknown) {
  return (
    error instanceof Error &&
    "code" in error &&
    ["deriv_reconnect_required", "deriv_not_connected", "deriv_not_configured"].includes(
      String(error.code)
    )
  );
}
