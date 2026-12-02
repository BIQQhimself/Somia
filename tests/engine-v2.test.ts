import assert from "node:assert/strict";
import test from "node:test";
import { evaluateGate, summarizeCombo } from "../src/lib/engine-v2/analytics";
import { walkForwardBacktest } from "../src/lib/engine-v2/backtest";
import { randomDirection } from "../src/lib/engine-v2/control";
import { gaussianFrom, payoutBreakeven, seededRandom } from "../src/lib/engine-v2/math";
import { MARKET_CATALOG, findMarket } from "../src/lib/engine-v2/markets";
import { decideRisk, normalizeRiskSettings, resolveStake } from "../src/lib/engine-v2/risk";
import { comboKey, selectCandidate } from "../src/lib/engine-v2/selector";
import { proposeTuning } from "../src/lib/engine-v2/tuning";
import type { AnalyticsTrade, ControlTrade, Signal, Tick } from "../src/lib/engine-v2/types";

function signal(quality: number, direction: Signal["direction"] = "Up"): Signal {
  return { quality, direction, reason: "test", strategy: "trend", evidence: [] };
}

function randomTicks(seed: number, count = 1600): Tick[] {
  const random = seededRandom(seed);
  let price = 1000;
  const ticks: Tick[] = [];
  for (let index = 0; index < count; index++) {
    price = Math.max(1, price * (1 + gaussianFrom(random) * 0.0012));
    const quote = Number(price.toFixed(2));
    ticks.push({ epoch: index, quote, digit: Number(quote.toFixed(2).slice(-1)) });
  }
  return ticks;
}

function trades(count: number, winRate: number): AnalyticsTrade[] {
  return Array.from({ length: count }, (_, index) => {
    const win = (index * 37 + 11) % 100 < Math.round(winRate * 100);
    return {
      botSlug: "aurora",
      symbol: "R_100",
      contractType: "CALL",
      durationSec: 42,
      stake: 1,
      pnl: win ? 0.94 : -1,
      outcome: win ? "win" : "loss",
      closedAt: index,
      environment: "demo",
    };
  });
}

function controls(count: number): ControlTrade[] {
  return Array.from({ length: count }, (_, index) => {
    const win = index % 2 === 0;
    return {
      comboKey: "aurora:R_100:CALL:42",
      botSlug: "aurora",
      symbol: "R_100",
      contractType: "CALL",
      durationSec: 42,
      stake: 1,
      pnl: win ? 0.94 : -1,
      outcome: win ? "win" : "loss",
      closedAt: index,
    };
  });
}

test("payout breakeven is the reciprocal of the total payout multiplier", () => {
  assert.equal(payoutBreakeven(1.94), 1 / 1.94);
  assert.equal(payoutBreakeven(2), 0.5);
  assert.equal(payoutBreakeven(0.5), 1);
});

test("selector skips a weak prior even when the setup looks tidy", () => {
  const market = findMarket("R_100")!;
  const result = selectCandidate({
    bot: { slug: "aurora", strategyKind: "trend", durationSec: 42, riskScore: 1 },
    signals: [{ market, signal: signal(65) }],
    statsByCombo: new Map(),
  });
  assert.equal(result.selection, null);
});

test("selector accepts only a high-confidence synthetic setup and records the breakeven line", () => {
  const market = findMarket("R_100")!;
  const result = selectCandidate({
    bot: { slug: "aurora", strategyKind: "trend", durationSec: 42, riskScore: 1 },
    signals: [{ market, signal: signal(95) }],
    statsByCombo: new Map(),
  });
  assert.ok(result.selection);
  assert.equal(result.selection.contractType, "CALL");
  assert.ok(result.selection.estimatedWinRate > result.selection.breakevenWinRate);
  assert.ok(result.selection.safetyMargin >= 0.02);
});

test("selector rejects a combo whose measured expectancy is negative", () => {
  const market = findMarket("frxEURUSD")!;
  const key = comboKey("aurora", market.symbol, "CALL", 42);
  const stats = summarizeCombo({
    comboKey: key,
    trades: trades(100, 0.4),
    controls: controls(100),
    outOfSamplePassed: true,
  });
  const result = selectCandidate({
    bot: { slug: "aurora", strategyKind: "trend", durationSec: 42, riskScore: 1 },
    signals: [{ market, signal: signal(95) }],
    statsByCombo: new Map([[key, stats]]),
  });
  assert.equal(result.selection, null);
});

test("risk sizing never increases after losses and respects the hard ceiling", () => {
  const base = {
    balance: 1000,
    baseStake: 10,
    quality: 90,
    volatility: 0.0008,
    guardLevel: 0,
    dailyPnl: 0,
    settings: { ...normalizeRiskSettings({ stakeMode: "fixed", stakeValue: 10 }), maxStakePerTrade: 50 },
    openPositions: [],
    candidate: {
      comboKey: "aurora:R_100:CALL:42",
      market: findMarket("R_100")!,
      estimatedExpectancy: 0.03,
    },
  };
  const first = resolveStake({ ...base, consecutiveLosses: 0 }).stake;
  const afterLosses = resolveStake({ ...base, consecutiveLosses: 4 }).stake;
  assert.ok(afterLosses < first, "stake must fall after losses, never rise");
  const capped = resolveStake({ ...base, baseStake: 1000, consecutiveLosses: 0 }).stake;
  assert.ok(capped <= 50);
});

test("risk caps block concurrent, exposure, correlation and daily-loss breaches", () => {
  const market = findMarket("R_100")!;
  const settings = normalizeRiskSettings({ stakeMode: "fixed", stakeValue: 10 });
  const candidate = { comboKey: "aurora:R_100:CALL:42", market, estimatedExpectancy: 0.03 };
  const base = {
    balance: 1000,
    baseStake: 10,
    quality: 90,
    volatility: 0.0008,
    guardLevel: 0,
    consecutiveLosses: 0,
    dailyPnl: 0,
    settings,
    openPositions: [],
    candidate,
  };
  assert.equal(decideRisk(base).allowed, true);
  assert.equal(
    decideRisk({ ...base, dailyPnl: -60 }).allowed,
    false,
    "daily loss limit must stop new trades"
  );
  assert.equal(
    decideRisk({
      ...base,
      openPositions: Array.from({ length: 5 }, () => ({
        comboKey: "x",
        symbol: "frxEURUSD",
        stake: 1,
        correlationGroup: "forex-major",
      })),
    }).allowed,
    false,
    "max concurrent trades must be enforced"
  );
  assert.equal(
    decideRisk({
      ...base,
      openPositions: [
        { comboKey: "x", symbol: "R_10", stake: 50, correlationGroup: "volatility-index" },
        { comboKey: "y", symbol: "R_25", stake: 50, correlationGroup: "volatility-index" },
        { comboKey: "z", symbol: "R_50", stake: 50, correlationGroup: "volatility-index" },
      ],
    }).allowed,
    false,
    "exposure and correlation guards must be enforced"
  );
  assert.equal(normalizeRiskSettings({ dailyLossLimitPct: 0.9 }).dailyLossLimitPct, 0.17);
});

test("gate stays closed without 500 demo trades, control significance and OOS", () => {
  const stats = summarizeCombo({
    comboKey: "aurora:R_100:CALL:42",
    trades: trades(499, 0.57),
    controls: controls(499),
    outOfSamplePassed: false,
  });
  const gate = evaluateGate(stats);
  assert.equal(gate.eligible, false);
  assert.ok(gate.reasons.some((reason) => reason.includes("500 demo trades")));
  assert.ok(gate.reasons.some((reason) => reason.includes("out-of-sample")));
});

test("gate opens only for positive lower bound, control significance, recent health and OOS", () => {
  const stats = summarizeCombo({
    comboKey: "aurora:R_100:CALL:42",
    trades: trades(600, 0.57),
    controls: controls(600),
    outOfSamplePassed: true,
  });
  const gate = evaluateGate(stats);
  assert.ok(stats.expectancyLowerBound > 0, `lower bound ${stats.expectancyLowerBound}`);
  assert.ok(stats.controlPValue < 0.05, `control p ${stats.controlPValue}`);
  assert.equal(gate.eligible, true, gate.reasons.join("; "));
});

test("random-entry control does not follow the signal direction", () => {
  const random = seededRandom(7);
  const directions = new Set(Array.from({ length: 40 }, () => randomDirection("Up", random)));
  assert.deepEqual([...directions].sort(), ["Down", "Up"]);
});

test("pure random series do not clear the walk-forward out-of-sample bar", () => {
  const market = findMarket("R_100")!;
  let passes = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const result = walkForwardBacktest(randomTicks(seed, 1800), {
      strategyKind: "trend",
      contractType: "CALL",
      durationSec: 42,
      payout: market.payouts.CALL ?? 1.94,
      entryEveryTicks: 3,
      latencyTicks: 1,
      slippageBps: 3,
      minQuality: 72,
    });
    if (result.outOfSamplePassed) passes += 1;
  }
  assert.ok(passes <= 1, `false-positive OOS passes: ${passes}/12`);
});

test("tuning proposals need positive out-of-sample evidence and never auto-apply", () => {
  const rejected = proposeTuning({
    current: { minQuality: 70, safetyMargin: 0.012 },
    evidence: { outOfSampleExpectancy: 0, outOfSampleLowerBound: 0, sampleTrades: 500, note: "flat" },
  });
  assert.equal(rejected, null);
  const proposal = proposeTuning({
    current: { minQuality: 70, safetyMargin: 0.012 },
    evidence: { outOfSampleExpectancy: 0.04, outOfSampleLowerBound: 0.01, sampleTrades: 500, note: "positive" },
  });
  assert.ok(proposal);
  assert.equal(proposal.status, "pending");
});

test("catalog contains multiple market classes for the shared selector", () => {
  const classes = new Set(MARKET_CATALOG.map((market) => market.marketClass));
  assert.ok(classes.has("synthetic"));
  assert.ok(classes.has("forex"));
  assert.ok(classes.has("crypto"));
  assert.ok(classes.has("index"));
});
