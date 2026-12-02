import "server-only";
import {
  addNotification,
  closeTrade,
  countTradesSince,
  closeControlTrade,
  getActiveParameterSet,
  getProfile,
  getRiskSettings,
  getRun,
  isKilled,
  listActiveRuns,
  listRuns,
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
  type RunRow,
  type TradeRow,
} from "./db";
import { getBot, RISK_PRESETS, riskGuardFor, type BotDefinition, type RiskTier } from "./bots";
import { marketFeed, type Tick } from "./market";
import { analyticsForEnvironment } from "./engine-v2/service";
import { statsForCombo } from "./engine-v2/analytics";
import { controlOutcome, exitTickAt, randomDirection } from "./engine-v2/control";
import { marketUniverse, correlationGroup } from "./engine-v2/markets";
import { baseStakeFor, decideRisk } from "./engine-v2/risk";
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
  const thresholds = riskGuardFor(bot);
  const drawdown = Math.max(0, run.peak_pnl - run.pnl);
  if (drawdown >= thresholds.pause * scale) return 3;
  if (drawdown >= thresholds.hard * scale) return 2;
  if (drawdown >= thresholds.soft * scale) return 1;
  return 0;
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

function userShield(userId: string, startingBalance: number): UserShield {
  const day = countTradesSince(userId, startOfDay());
  const week = countTradesSince(userId, startOfWeek());
  const dailyLoss = Math.max(0, -day.pnl);
  const weeklyLoss = Math.max(0, -week.pnl);
  const dailySoft = startingBalance * 0.025;
  const dailyHard = startingBalance * 0.05;
  const weeklySoft = startingBalance * 0.06;
  const weeklyHard = startingBalance * 0.1;

  if (dailyLoss >= dailyHard) {
    return {
      level: 2,
      note: `Daily shield: today is down $${dailyLoss.toFixed(2)}. Size cut 55% and only A+ setups are allowed.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (weeklyLoss >= weeklyHard) {
    return {
      level: 2,
      note: `Weekly shield: the week is down $${weeklyLoss.toFixed(2)}. Size cut 55% and only A+ setups are allowed.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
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

function marketTradeResult(trade: TradeRow, ticks: Tick[]): TradeResult {
  const exit = exitTickAt(ticks, trade.closes_at) ?? ticks[ticks.length - 1];
  const direction = trade.direction;
  const payout = trade.expected_payout ?? 1.9;
  const win =
    direction === "Up"
      ? exit.quote > trade.entry_price
      : direction === "Down"
        ? exit.quote < trade.entry_price
        : direction === "Even"
          ? exit.digit % 2 === 0
          : exit.digit % 2 === 1;
  const pnl = round(win ? trade.stake * (payout - 1) : -trade.stake);
  return {
    exitPrice: exit.quote,
    pnl,
    outcome: win ? "win" : "loss",
    exitReason: win ? "Contract finished in profit at expiry." : "Contract finished out of the money at expiry.",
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

function bumpBadge(userId: string, badgeId: string) {
  const profile = getProfile(userId);
  if (!profile) return;
  const badges: string[] = JSON.parse(profile.badges || "[]");
  if (badges.includes(badgeId)) return;
  badges.push(badgeId);
  updateProfile(userId, { badges: JSON.stringify(badges) });
  notify(
    userId,
    "badge",
    `Badge unlocked · ${BADGE_LABELS[badgeId] ?? "New badge"}`,
    "A new milestone in your night shift. It is waiting in your trophy case.",
    { badgeId }
  );
}

function touchStreak(userId: string, outcome: "win" | "loss") {
  if (outcome !== "win") return;
  const profile = getProfile(userId);
  if (!profile) return;
  const today = todayKey();
  if (profile.last_streak_day === today) return;

  const yesterday = todayKey(new Date(Date.now() - 86_400_000));
  const streak = profile.last_streak_day === yesterday ? profile.streak + 1 : 1;
  updateProfile(userId, {
    streak,
    longest_streak: Math.max(profile.longest_streak, streak),
    last_streak_day: today,
  });

  if (streak === 3) bumpBadge(userId, "streak_3");
  if (streak === 7) bumpBadge(userId, "streak_7");
  if (streak === 3 || streak === 7) {
    notify(
      userId,
      "streak",
      `${streak}-day winning streak`,
      "Consistency compounds. Your bots are quietly stacking good days.",
      { streak }
    );
  }
}

// --- Per-bot Risk Guard ---
function applyRiskGuard(run: RunRow, bot: BotDefinition, nextPnl: number) {
  const profile = getProfile(run.user_id);
  const startingBalance = profile?.starting_balance ?? 1000;
  const scale = Math.max(0.6, startingBalance / 1000);
  const updated: RunRow = { ...run, pnl: nextPnl };
  const drawdownLevel = guardLevelFor(updated, bot, scale);
  const lossGuard = userShield(run.user_id, startingBalance);

  let level = drawdownLevel;
  let note = "";
  if (lossGuard.level > level) {
    level = lossGuard.level;
    note = lossGuard.note;
  }

  const drawdown = Math.max(0, run.peak_pnl - nextPnl);
  if (drawdownLevel === 3) {
    note = `Drawdown reached $${drawdown.toFixed(
      2
    )}. Paused for 8 minutes, then resumes with a smaller position.`;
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
      ? run.guard_paused_until > Date.now()
        ? run.guard_paused_until
        : Date.now() + 8 * 60_000
      : 0;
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
    bumpBadge(run.user_id, "guardian");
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
        `${note} Position size is now ${Math.round(factor * 100)}% of normal.`,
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

function recordClose(run: RunRow, bot: BotDefinition, trade: TradeRow, result: TradeResult) {
  const now = Date.now();
  closeTrade(trade.id, {
    exitPrice: result.exitPrice,
    outcome: result.outcome,
    pnl: result.pnl,
    digit: result.digit,
    exitReason: result.exitReason,
    actualEv: result.actualEv ?? (trade.stake > 0 ? Math.round((result.pnl / trade.stake) * 100000) / 100000 : 0),
  });
  if (trade.client_order_id) {
    updateDerivOrder(trade.client_order_id, {
      status: "closed",
      error: null,
    });
  }
  if (trade.broker === "deriv" && result.balanceAfter == null && run.deriv_account_id) {
    const account = getDerivTradingAccount(run.user_id, run.deriv_account_id);
    if (account) {
      updateDerivAccountBalance(run.user_id, account.account_id, account.balance + result.pnl);
    }
  }

  const pnl = round(run.pnl + result.pnl);
  const peak = Math.max(run.peak_pnl, pnl);
  const drawdown = Math.max(run.max_drawdown, round(peak - pnl));
  const equity = JSON.parse(run.equity || "[]") as { t: number; v: number }[];
  equity.push({ t: now, v: pnl });
  if (equity.length > 180) equity.splice(0, equity.length - 180);

  const wins = run.wins + (result.outcome === "win" ? 1 : 0);
  const losses = run.losses + (result.outcome === "loss" ? 1 : 0);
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

  bumpBadge(run.user_id, "first_light");
  if (result.outcome === "win") {
    bumpBadge(run.user_id, "first_win");
    const hour = new Date().getHours();
    if (hour < 5) bumpBadge(run.user_id, "night_owl");
    touchStreak(run.user_id, "win");
    if (pnl >= 25) bumpBadge(run.user_id, "profit_25");
  }
  if (result.outcome === "win" && result.pnl >= 4) {
    notify(
      run.user_id,
      "win",
      `${bot.name} closed a win`,
      `+${result.pnl.toFixed(2)} added while you were away.`,
      { runId: run.id, pnl: result.pnl }
    );
  }

  const guard = applyRiskGuard(current, bot, pnl);
  current.risk_level = guard.level;
  current.guard_note = guard.note;
  current.guard_paused_until = guard.pausedUntil;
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
  return round(starting + listRuns(userId).reduce((sum, run) => sum + run.pnl, 0));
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

function selectionForRun(run: RunRow, bot: BotDefinition, now: number) {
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
  const parameters = JSON.parse(getActiveParameterSet().parameters_json) as Record<string, number>;
  const result = selectCandidate({
    bot: {
      slug: bot.slug,
      strategyKind: bot.strategyKind as StrategyKind,
      durationSec: bot.durationSec,
      riskScore: bot.riskScore,
    },
    signals,
    statsByCombo: statsFor(environment === "real" ? "demo" : environment),
    now,
    maxDurationSec: clamp(Number(parameters.maxDurationSec) || 300, 60, 300),
    safetyMargin: clamp(Number(parameters.safetyMargin) || 0.012, 0.008, 0.03),
    minQuality: clamp((Number(parameters.minQuality) || 70) + Math.max(0, run.risk_level) * 3, 60, 95),
    syntheticQualityFloor: clamp(
      (Number(parameters.syntheticQualityFloor) || 78) + Math.max(0, run.risk_level) * 2,
      70,
      98
    ),
    allowedCombos: environment === "real" ? validatedCombosFor(bot.slug) : undefined,
  });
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
  if (now < current.next_trade_at) return;
  if (listOpenTradesForRun(run.id).length > 0) return;

  const selection = selectionForRun(current, bot, now);
  if (!selection) {
    updateRun(run.id, { next_trade_at: now + Math.max(2500, Math.round(bot.intervalSec * 400)) });
    return;
  }

  const settings = getRiskSettings(run.user_id);
  const dailyPnl = countTradesSince(run.user_id, startOfDay()).pnl;
  const balance = accountBalanceFor(current);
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
        { reasons: risk.reasons }
      );
    }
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
        stake: risk.stake,
        quote,
        selection,
      });
      if (placed.tradeId) {
        openControlFor({
          run: current,
          bot,
          selection,
          stake: risk.stake,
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
      stake: risk.stake,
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
      stake: risk.stake,
      entryPrice: quote,
      closesAt,
      environment: environmentForRun(current),
    });
  }

  updateRun(run.id, {
    next_trade_at: closesAt + Math.max(1500, bot.intervalSec * 200),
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
