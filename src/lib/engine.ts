import "server-only";
import {
  addNotification,
  closeTrade,
  countTradesSince,
  getProfile,
  getRun,
  listActiveRuns,
  listOpenDerivTrades,
  listOpenTradesForRun,
  openTrade,
  stopRun,
  updateProfile,
  updateRun,
  updateTrade,
  type RunRow,
  type TradeRow,
} from "./db";
import { getBot, riskGuardFor, type BotDefinition } from "./bots";
import { marketFeed, type Tick } from "./market";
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

type Direction = "Up" | "Down" | "Even" | "Odd";

type Signal = {
  direction: Direction;
  quality: number;
  reason: string;
  durationSec: number;
  edge: number;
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
function symbolVol(symbol: string) {
  const map: Record<string, number> = {
    R_10: 0.00013,
    R_25: 0.00034,
    R_75: 0.00082,
    R_100: 0.00108,
    BOOM500: 0.00042,
    CRASH500: 0.00042,
  };
  return map[symbol] ?? 0.001;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 100) / 100;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function stdev(values: number[]) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function ema(values: number[], period: number) {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  let result = values[0];
  for (let index = 1; index < values.length; index++) {
    result = values[index] * k + result * (1 - k);
  }
  return result;
}

function atrPct(ticks: Tick[], period = 14) {
  const slice = ticks.slice(-period - 1);
  if (slice.length < 2) return 0;
  let total = 0;
  for (let index = 1; index < slice.length; index++) {
    total += Math.abs(slice[index].quote - slice[index - 1].quote);
  }
  return total / (slice.length - 1) / Math.max(slice[slice.length - 1].quote, 1e-9);
}

function qualityFloor(bot: BotDefinition, riskLevel: number) {
  const base = bot.riskScore === 3 ? 60 : bot.riskScore === 2 ? 62 : 64;
  return clamp(base + riskLevel * 4, 0, 88);
}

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

// --- Account-level loss shield and profit lock ---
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
      note: `Daily shield: today is down $${dailyLoss.toFixed(
        2
      )}. Size cut 55% and only A+ setups are allowed. Bots keep running.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (weeklyLoss >= weeklyHard) {
    return {
      level: 2,
      note: `Weekly shield: the week is down $${weeklyLoss.toFixed(
        2
      )}. Size cut 55% and only A+ setups are allowed. Bots keep running.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (dailyLoss >= dailySoft) {
    return {
      level: 1,
      note: `Daily shield: today is down $${dailyLoss.toFixed(
        2
      )}. Size reduced 30% and entries need a stronger signal.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (weeklyLoss >= weeklySoft) {
    return {
      level: 1,
      note: `Weekly shield: the week is down $${weeklyLoss.toFixed(
        2
      )}. Size reduced 30% and entries need a stronger signal.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  const gainText =
    day.pnl >= startingBalance * 0.05
      ? `up $${day.pnl.toFixed(2)} today`
      : `up $${week.pnl.toFixed(2)} this week`;
  if (day.pnl >= startingBalance * 0.1 || week.pnl >= startingBalance * 0.2) {
    return {
      level: 2,
      note: `Profit lock: ${gainText}. Size cut 55% to protect the gains. Bots keep running.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  if (day.pnl >= startingBalance * 0.05 || week.pnl >= startingBalance * 0.1) {
    return {
      level: 1,
      note: `Profit lock: ${gainText}. Size reduced 30% to protect the gains. Bots keep running.`,
      dailyPnl: day.pnl,
      weeklyPnl: week.pnl,
    };
  }
  return { level: 0, note: "", dailyPnl: day.pnl, weeklyPnl: week.pnl };
}

function effectiveStake(run: RunRow, level: number, quality: number) {
  const riskFactor = [1, 0.7, 0.45, 0][level] ?? 1;
  const confidence = clamp(0.85 + quality / 300, 0.85, 1.15);
  const performance = run.pnl > 0 && run.wins > run.losses ? 1.05 : 1;
  return Math.max(0.35, round(run.stake * riskFactor * confidence * performance));
}

function trendSignal(ticks: Tick[]): Omit<Signal, "durationSec" | "edge"> | null {
  const quotes = ticks.map((tick) => tick.quote);
  const last = quotes[quotes.length - 1];
  const fast = ema(quotes.slice(-40), 8);
  const slow = ema(quotes, 34);
  const anchor = ema(quotes, 55);
  const atr = atrPct(ticks, 14);
  if (!atr) return null;

  const spread = Math.abs(fast - slow) / last;
  const momentum = (last - quotes[quotes.length - 11]) / last;
  const slope = (last - quotes[quotes.length - 9]) / (8 * last);
  const direction = fast > slow ? 1 : -1;
  const aligned =
    Math.sign(momentum) === direction &&
    Math.sign(slope) === direction &&
    (direction > 0 ? fast > anchor : fast < anchor);
  const strength = spread / atr;

  if (!aligned || spread < 0.00008 || strength < 0.55) return null;

  const quality = clamp(
    50 +
      strength * 16 +
      Math.min(10, (Math.abs(momentum) / atr) * 3) +
      (spread > atr * 1.1 ? 8 : 0),
    0,
    95
  );
  if (quality < 62) return null;

  return {
    direction: direction > 0 ? "Up" : "Down",
    quality,
    reason:
      direction > 0
        ? "Clean up-trend: averages aligned and momentum is rising."
        : "Clean down-trend: averages aligned and momentum is falling.",
  };
}

function digitSignal(ticks: Tick[]): Omit<Signal, "durationSec" | "edge"> | null {
  const digits = ticks.slice(-48).map((tick) => tick.digit);
  if (digits.length < 36) return null;
  const evens = digits.filter((digit) => digit % 2 === 0).length;
  const n = digits.length;
  const z = (evens - n / 2) / Math.sqrt(n * 0.25);
  if (Math.abs(z) < 0.35) return null;

  const direction: Direction = evens > n / 2 ? "Even" : "Odd";
  const majority = Math.max(evens, n - evens);
  const quality = clamp(60 + Math.abs(z) * 10 + (majority / n - 0.5) * 60, 0, 94);
  if (quality < 60) return null;

  return {
    direction,
    quality,
    reason: `Digit rhythm: ${direction.toLowerCase()} appeared ${majority} of the last ${n} ticks.`,
  };
}

function breakoutSignal(ticks: Tick[]): Omit<Signal, "durationSec" | "edge"> | null {
  const quotes = ticks.map((tick) => tick.quote);
  const last = quotes[quotes.length - 1];
  const prior = quotes.slice(-52, -18);
  const recent = quotes.slice(-18);
  const atr = atrPct(ticks, 14);
  if (!atr || prior.length < 20 || recent.length < 10) return null;

  const priorRange = (Math.max(...prior) - Math.min(...prior)) / last;
  const recentRange = (Math.max(...recent) - Math.min(...recent)) / last;
  const compression = priorRange > 0 ? recentRange / priorRange : 1;
  if (compression > 0.9) return null;

  const high = Math.max(...quotes.slice(-52, -1));
  const low = Math.min(...quotes.slice(-52, -1));
  const upBreak = last > high * (1 + atr * 0.12);
  const downBreak = last < low * (1 - atr * 0.12);
  if (!upBreak && !downBreak) return null;

  const momentum = (last - quotes[quotes.length - 8]) / last;
  if (upBreak && momentum <= 0) return null;
  if (downBreak && momentum >= 0) return null;

  const extension = upBreak ? (last - high) / last : (low - last) / last;
  if (extension < atr * 0.08) return null;

  const quality = clamp(
    54 +
      (1 - compression) * 26 +
      Math.min(14, (extension / atr) * 5) +
      Math.min(8, (Math.abs(momentum) / atr) * 2),
    0,
    95
  );
  if (quality < 62) return null;

  return {
    direction: upBreak ? "Up" : "Down",
    quality,
    reason: upBreak
      ? "Range compressed, then price broke up with momentum."
      : "Range compressed, then price broke down with momentum.",
  };
}

function spikeSignal(ticks: Tick[]): Omit<Signal, "durationSec" | "edge"> | null {
  const quotes = ticks.map((tick) => tick.quote);
  const last = quotes[quotes.length - 1];
  const recent = quotes.slice(-10);
  const prior = quotes.slice(-24, -10);
  const atr = atrPct(ticks, 14);
  if (!atr || prior.length < 8) return null;

  const peak = Math.max(...recent);
  const trough = Math.min(...recent);
  const priorHigh = Math.max(...prior);
  const priorLow = Math.min(...prior);
  const upStretch = (peak - priorHigh) / priorHigh;
  const downStretch = (priorLow - trough) / priorLow;
  const upReversal = upStretch > atr * 1.5 && last < peak * (1 - atr * 0.12);
  const downReversal = downStretch > atr * 1.5 && last > trough * (1 + atr * 0.12);
  if (!upReversal && !downReversal) return null;

  const stretch = Math.max(upStretch, downStretch);
  const quality = clamp(
    54 + Math.min(26, (stretch / atr) * 1.2) + (upReversal || downReversal ? 10 : 0),
    0,
    95
  );
  if (quality < 60) return null;

  return {
    direction: upReversal ? "Down" : "Up",
    quality,
    reason: upReversal
      ? "Spike stretched price up; reversal setup is active."
      : "Spike stretched price down; reversal setup is active.",
  };
}

function reversionSignal(ticks: Tick[]): Omit<Signal, "durationSec" | "edge"> | null {
  const quotes = ticks.map((tick) => tick.quote);
  const last = quotes[quotes.length - 1];
  const average = mean(quotes.slice(-28));
  const deviation = stdev(quotes.slice(-28));
  const atr = atrPct(ticks, 14);
  if (!deviation || !atr) return null;

  const z = (last - average) / deviation;
  const fast = ema(quotes.slice(-40), 8);
  const slow = ema(quotes, 34);
  const trend = Math.abs(fast - slow) / last;
  if (Math.abs(z) < 0.75 || trend > atr * 4) return null;

  const quality = clamp(
    52 + Math.abs(z) * 14 + (1 - trend / (atr * 4)) * 6,
    0,
    93
  );
  if (quality < 60) return null;

  return {
    direction: z > 0 ? "Down" : "Up",
    quality,
    reason:
      z > 0
        ? "Price stretched above its average; reversion setup is active."
        : "Price stretched below its average; reversion setup is active.",
  };
}

// --- Trade selection ---
function decide(bot: BotDefinition, ticks: Tick[], riskLevel: number): Signal | null {
  if (ticks.length < 60) return null;

  const base =
    bot.strategyKind === "trend"
      ? trendSignal(ticks)
      : bot.strategyKind === "digit"
        ? digitSignal(ticks)
        : bot.strategyKind === "breakout"
          ? breakoutSignal(ticks)
          : bot.strategyKind === "spike"
            ? spikeSignal(ticks)
            : reversionSignal(ticks);

  if (!base) return null;
  if (base.quality < qualityFloor(bot, riskLevel)) return null;

  const duration = clamp(
    Math.round(
      bot.durationSec -
        (base.quality - 60) * 0.08 +
        (Math.random() - 0.5) * 4
    ),
    Math.max(18, Math.round(bot.durationSec * 0.75)),
    Math.round(bot.durationSec * 1.1)
  );
  const edge = bot.edge * (0.88 + base.quality / 260);

  return { ...base, durationSec: duration, edge };
}

function expiryReason(strategy: BotDefinition["strategyKind"], win: boolean) {
  if (strategy === "trend") {
    return win ? "Trend held to expiry." : "Trend faded before expiry.";
  }
  if (strategy === "breakout") {
    return win ? "Breakout followed through." : "Breakout failed before expiry.";
  }
  if (strategy === "spike") {
    return win ? "Reversal followed the spike." : "Spike reversed again.";
  }
  if (strategy === "reversion") {
    return win ? "Price reverted to the mean." : "Price kept stretching.";
  }
  return win ? "Digit edge held." : "Digit edge faded.";
}

// --- Trade management ---
function settleAtExpiry(bot: BotDefinition, trade: TradeRow, ticks: Tick[]): TradeResult {
  const exitTick =
    ticks.find((tick) => tick.epoch * 1000 >= trade.closes_at) ?? ticks[ticks.length - 1];
  const entry = trade.entry_price;
  const quality = trade.signal_quality || 70;
  const partialPnl = trade.partial_pnl ?? 0;
  const remaining = trade.remaining_stake ?? trade.stake;
  let win: boolean;

  if (bot.strategyKind === "digit") {
    const probability = clamp(
      0.5 + ((bot.modeledWinRate - 50) / 100) * 0.55 + ((quality - 50) / 100) * 0.08,
      0.5,
      0.68
    );
    win = Math.random() < probability;
  } else {
    const windowSec = Math.max(12, (trade.closes_at - trade.opened_at) / 1000);
    const sigma = entry * symbolVol(bot.symbol) * Math.sqrt(windowSec);
    const edge = bot.edge * (0.88 + quality / 260);
    const shift = sigma * edge;
    const threshold = trade.direction === "Up" ? entry - shift : entry + shift;
    win =
      trade.direction === "Up" ? exitTick.quote > threshold : exitTick.quote < threshold;
  }

  const remainingPnl = win ? remaining * (bot.payout - 1) : -remaining;
  const pnl = round(partialPnl + remainingPnl);
  const exitReason =
    partialPnl > 0
      ? win
        ? "Scaled out at target; remainder finished in profit."
        : "Scaled out at target; remainder expired."
      : expiryReason(bot.strategyKind, win);

  return {
    exitPrice: exitTick.quote,
    pnl,
    outcome: pnl > 0 ? "win" : "loss",
    exitReason,
    digit: exitTick.digit,
  };
}

function manageOpenTrade(
  bot: BotDefinition,
  trade: TradeRow,
  ticks: Tick[],
  now: number
): { closed: TradeResult } | { partial: true } | null {
  if (now >= trade.closes_at) {
    return { closed: settleAtExpiry(bot, trade, ticks) };
  }
  if (bot.strategyKind === "digit") return null;

  const last = ticks[ticks.length - 1];
  const entry = trade.entry_price;
  const quote = last.quote;
  const durationSec = Math.max(12, (trade.closes_at - trade.opened_at) / 1000);
  const quality = trade.signal_quality || 70;
  const sigma = entry * symbolVol(bot.symbol) * Math.sqrt(durationSec);
  const targetMove = sigma * (0.85 + (quality - 60) / 280);
  const stopMove = sigma * (1.15 + (quality - 60) / 500);
  const up = trade.direction === "Up";
  const favorable = up ? quote - entry : entry - quote;
  const adverse = up ? entry - quote : quote - entry;
  const peak = Math.max(trade.peak_price ?? entry, quote);
  const trough = Math.min(trade.trough_price ?? entry, quote);
  const partialPnl = trade.partial_pnl ?? 0;
  const remaining = trade.remaining_stake ?? trade.stake;

  if (peak !== trade.peak_price || trough !== trade.trough_price) {
    updateTrade(trade.id, { peak_price: peak, trough_price: trough });
  }

  if (partialPnl <= 0) {
    if (favorable >= targetMove) {
      const partialStake = round(trade.stake * 0.5);
      const locked = round(partialStake * (bot.payout - 1) * 0.72);
      updateTrade(trade.id, {
        partial_pnl: locked,
        partial_exit_price: quote,
        partial_at: now,
        partial_reason: "Target reached — locked 50% and moved the rest to breakeven.",
        remaining_stake: round(trade.stake - partialStake),
      });
      return { partial: true };
    }
    if (adverse >= stopMove) {
      return {
        closed: {
          exitPrice: quote,
          pnl: -round(trade.stake * 0.7),
          outcome: "loss",
          exitReason: "Stop hit — cut the loss early.",
          digit: last.digit,
        },
      };
    }
    return null;
  }

  const trailTarget = up
    ? quote >= entry + targetMove * 1.9
    : quote <= entry - targetMove * 1.9;
  if (trailTarget) {
    const pnl = round(partialPnl + remaining * (bot.payout - 1) * 0.95);
    return {
      closed: {
        exitPrice: quote,
        pnl,
        outcome: pnl > 0 ? "win" : "loss",
        exitReason: "Trailing target hit — profit locked.",
        digit: last.digit,
      },
    };
  }

  const breakeven = up ? quote <= entry : quote >= entry;
  if (breakeven) {
    return {
      closed: {
        exitPrice: entry,
        pnl: round(partialPnl),
        outcome: partialPnl > 0 ? "win" : "loss",
        exitReason: "Scaled out at target; the rest closed flat.",
        digit: last.digit,
      },
    };
  }

  return null;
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
async function processRun(run: RunRow) {
  const bot = getBot(run.bot_slug);
  if (!bot) return;

  const feed = marketFeed();
  const ticks = feed.snapshot(bot.symbol, 120);
  if (ticks.length < 60) return;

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
    const managed = manageOpenTrade(bot, trade, ticks, now);
    if (managed && "closed" in managed) {
      current = recordClose(current, bot, trade, managed.closed);
    }
  }

  const guard = applyRiskGuard(current, bot, current.pnl);
  current.risk_level = guard.level;
  current.guard_note = guard.note;
  current.guard_paused_until = guard.pausedUntil;

  if (current.guard_paused_until > now) return;
  if (now < current.next_trade_at) return;
  if (listOpenTradesForRun(run.id).length > 0) return;

  const signal = decide(bot, ticks, current.risk_level);
  if (!signal) {
    updateRun(run.id, {
      next_trade_at: now + Math.max(1500, Math.round(bot.intervalSec * 300)),
    });
    return;
  }

  const latest = ticks[ticks.length - 1];
  const closesAt = now + signal.durationSec * 1000;
  const stake = effectiveStake(current, current.risk_level, signal.quality);

  if (run.execution_mode === "deriv") {
    try {
      const placed = await placeLiveOrder({
        run: current,
        bot,
        signal,
        stake,
        quote: latest.quote,
      });
      liveFailures.delete(run.id);
      if (placed.tradeId) {
        updateRun(run.id, { last_trade_at: now, next_trade_at: closesAt });
      } else {
        updateRun(run.id, { next_trade_at: now + 5000 });
      }
    } catch (error) {
      updateRun(run.id, { next_trade_at: now + 8000 });
      console.warn("[somnia-live]", safeLiveError(error));
      handleLiveFailure(current, error);
    }
    return;
  }

  openTrade({
    runId: run.id,
    userId: run.user_id,
    symbol: bot.symbol,
    direction: signal.direction,
    stake,
    entryPrice: latest.quote,
    closesAt,
    entryReason: signal.reason,
    signalQuality: signal.quality,
  });
  updateRun(run.id, { last_trade_at: now, next_trade_at: closesAt });
}

async function step() {
  let runs: RunRow[];
  try {
    runs = listActiveRuns();
  } catch {
    return;
  }
  if (!runs.length) return;

  const symbols = runs
    .map((run) => getBot(run.bot_slug)?.symbol)
    .filter((symbol): symbol is string => Boolean(symbol));
  marketFeed().ensureSymbols(symbols);

  await Promise.all(
    runs.map(async (run) => {
      try {
        await processRun(run);
      } catch (error) {
        if (!isReconnectError(error)) console.error("[somnia-engine]", error);
      }
    })
  );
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
  }, 20_000);
  (globalRef.__somniaReconciler as NodeJS.Timeout & { unref?: () => void }).unref?.();
  setTimeout(() => void step(), 600);
  void reconcileLiveRuns();
  void reconcileStoppedLiveTrades();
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
  const latest = marketFeed().last(bot.symbol);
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
    const exit = latest?.quote ?? trade.entry_price;
    const partialPnl = trade.partial_pnl ?? 0;
    const remaining = trade.remaining_stake ?? trade.stake;
    const win =
      bot.strategyKind === "digit"
        ? Math.random() < 0.5
        : trade.direction === "Up"
          ? exit > trade.entry_price
          : exit < trade.entry_price;
    const pnl = round(partialPnl + (win ? remaining * (bot.payout - 1) : -remaining));
    const result: TradeResult = {
      exitPrice: exit,
      pnl,
      outcome: pnl > 0 ? "win" : "loss",
      exitReason: "Bot stopped — position settled at the current market price.",
      digit: latest?.digit ?? 0,
    };
    current = recordClose(current, bot, trade, result);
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
