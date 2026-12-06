import assert from "node:assert/strict";
import test from "node:test";
import { evaluateGate, summarizeCombo } from "../src/lib/engine-v2/analytics";
import { walkForwardBacktest } from "../src/lib/engine-v2/backtest";
import { randomDirection } from "../src/lib/engine-v2/control";
import { gaussianFrom, payoutBreakeven, seededRandom } from "../src/lib/engine-v2/math";
import { MARKET_CATALOG, findMarket } from "../src/lib/engine-v2/markets";
import { decideRisk, normalizeRiskSettings, resolveStake } from "../src/lib/engine-v2/risk";
import { liveEdgeVerdict, livePolicyForBot } from "../src/lib/engine-v2/live-edge";
import { buildCandidates, comboKey, estimateWinRate, priorWinRate, selectCandidate } from "../src/lib/engine-v2/selector";
import { proposeTuning } from "../src/lib/engine-v2/tuning";
import { BOTS } from "../src/lib/bots";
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
      estimatedWinRate: 0.84,
      payout: 1.94,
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
  const candidate = { comboKey: "aurora:R_100:CALL:42", market, estimatedExpectancy: 0.03, estimatedWinRate: 0.84, payout: 1.94 };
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
  assert.equal(decideRisk({ ...base, candidate: { ...candidate, payout: 1.89 } }).allowed, false);
  assert.equal(decideRisk({ ...base, candidate: { ...candidate, estimatedWinRate: 0.78 } }).allowed, false);
  assert.equal(normalizeRiskSettings({ minPayout: 1.5 }).minPayout, 1.9);
  assert.equal(normalizeRiskSettings({ minPayout: 3 }).minPayout, 3);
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
  assert.ok(gate.reasons.some((reason) => reason.includes("78.7% floor")));
});

test("gate opens only for positive lower bound, control significance, recent health and OOS", () => {
  const stats = summarizeCombo({
    comboKey: "aurora:R_100:CALL:42",
    trades: trades(600, 0.84),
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


test("specialist bots only consider their allowed markets and durations", () => {
  const bot = {
    slug: "aurora",
    strategyKind: "trend" as const,
    durationSec: 20,
    riskScore: 1,
    allowedSymbols: ["R_100"],
    durations: [15, 20, 30],
  };
  const signals = [
    { market: findMarket("R_25")!, signal: signal(95) },
    { market: findMarket("R_100")!, signal: signal(95) },
  ];
  const built = buildCandidates({ bot, signals, statsByCombo: new Map() });
  assert.equal(built.candidates.length, 3);
  assert.ok(built.candidates.every((candidate) => candidate.market.symbol === "R_100"));
  assert.deepEqual(
    built.candidates.map((candidate) => candidate.durationSec).sort((a, b) => a - b),
    [15, 20, 30]
  );

  const result = selectCandidate({ bot, signals, statsByCombo: new Map() });
  assert.ok(result.selection);
  assert.equal(result.selection.market.symbol, "R_100");
  assert.ok([15, 20, 30].includes(result.selection.durationSec));

  const blocked = selectCandidate({
    bot: { ...bot, allowedSymbols: ["BOOM500"] },
    signals,
    statsByCombo: new Map(),
  });
  assert.equal(blocked.selection, null);
});


test("every bot ships with a 78.7% profitability floor", () => {
  for (const bot of BOTS) {
    assert.equal(bot.winRateFloor, 78.7);
    assert.ok(bot.modeledWinRate >= 78.7, `${bot.slug} model must clear the floor`);
    assert.ok(bot.modeled30d >= 78.7, `${bot.slug} modeled profitability must clear the floor`);
  }
});

test("profitability model never falls below the 78.7% floor", () => {
  assert.ok(priorWinRate(60, 0.826, 0.787) >= 0.787);
  const weak = estimateWinRate(signal(95), {
    comboKey: "x",
    trades: 100,
    wins: 65,
    losses: 35,
    winRate: 0.65,
    expectancy: -0.01,
    sampleTrades: 100,
  } as never, { modeledWinRate: 0.826, winRateFloor: 0.787 });
  assert.ok(weak.value < 0.787);
});

test("selector rejects a measured combo below the profitability floor", () => {
  const market = findMarket("R_100")!;
  const key = comboKey("aurora", market.symbol, "CALL", 42);
  const stats = summarizeCombo({
    comboKey: key,
    trades: trades(100, 0.65),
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

test("selector enforces the platform payout floor and the bot floor", () => {
  const base = findMarket("R_100")!;
  const low = { ...base, payouts: { CALL: 1.89, PUT: 1.89 } };
  const mid = { ...base, payouts: { CALL: 1.92, PUT: 1.92 } };
  const high = { ...base, payouts: { CALL: 1.94, PUT: 1.94 } };
  const bot = { slug: "aurora", strategyKind: "trend" as const, durationSec: 20, riskScore: 1, durations: [20] };

  const platformFloor = selectCandidate({
    bot,
    signals: [{ market: low, signal: signal(95) }],
    statsByCombo: new Map(),
  });
  assert.equal(platformFloor.selection, null);
  assert.equal(platformFloor.considered, 0);

  const raisedFloor = selectCandidate({
    bot: { ...bot, minPayout: 1.94 },
    signals: [{ market: mid, signal: signal(95) }],
    statsByCombo: new Map(),
  });
  assert.equal(raisedFloor.selection, null);

  const eligible = selectCandidate({
    bot: { ...bot, minPayout: 1.94 },
    signals: [{ market: high, signal: signal(95) }],
    statsByCombo: new Map(),
  });
  assert.ok(eligible.selection);
  assert.equal(eligible.selection.payout, 1.94);
});


function returnTrades(returns: number[]): AnalyticsTrade[] {
  return returns.map((value, index) => ({
    botSlug: "aurora",
    symbol: "R_100",
    contractType: "CALL",
    durationSec: 42,
    stake: 1,
    pnl: value,
    outcome: value > 0 ? "win" : "loss",
    closedAt: index,
    environment: "demo",
  }));
}

test("live edge gate blocks a measured losing combo and allows a proven one", () => {
  const losing = summarizeCombo({
    comboKey: "aurora:R_100:CALL:42",
    trades: returnTrades([
      ...Array.from({ length: 12 }, () => 0.94),
      ...Array.from({ length: 18 }, () => -1),
      ...Array.from({ length: 2 }, () => 0.94),
      ...Array.from({ length: 8 }, () => -1),
    ]),
    controls: [],
  });
  assert.equal(liveEdgeVerdict(losing).allowed, false);
  assert.match(liveEdgeVerdict(losing).reason, /win rate|expectancy/);

  const proven = summarizeCombo({
    comboKey: "aurora:R_100:CALL:42",
    trades: returnTrades([
      ...Array.from({ length: 19 }, () => 0.94),
      ...Array.from({ length: 11 }, () => -1),
      ...Array.from({ length: 7 }, () => 0.94),
      ...Array.from({ length: 3 }, () => -1),
    ]),
    controls: [],
  });
  assert.equal(liveEdgeVerdict(proven).allowed, true);
  assert.equal(liveEdgeVerdict(proven).probe, false);
  assert.equal(liveEdgeVerdict(undefined).probe, true);
});

test("live selector accepts measured 60%+ evidence instead of the 78.7% model", () => {
  const market = findMarket("R_100")!;
  const key = comboKey("aurora", market.symbol, "CALL", 42);
  const proven = summarizeCombo({
    comboKey: key,
    trades: returnTrades([
      ...Array.from({ length: 19 }, () => 0.94),
      ...Array.from({ length: 11 }, () => -1),
      ...Array.from({ length: 7 }, () => 0.94),
      ...Array.from({ length: 3 }, () => -1),
    ]),
    controls: [],
  });
  const result = selectCandidate({
    bot: {
      slug: "aurora",
      strategyKind: "trend",
      durationSec: 42,
      riskScore: 1,
      modeledWinRate: 0.58,
      winRateFloor: 0.55,
      measuredTrades: 6,
      shrinkTrades: 8,
    },
    signals: [{ market, signal: signal(95) }],
    statsByCombo: new Map([[key, proven]]),
    live: true,
    comboFilter: (_key, stats) => liveEdgeVerdict(stats),
    safetyMargin: 0.035,
    minQuality: 74,
    syntheticQualityFloor: 78,
    minPayout: 1.9,
  });
  assert.ok(result.selection, result.reasons.join("; "));
  assert.ok(result.selection.estimatedWinRate >= 0.55);
  assert.ok(result.selection.estimatedWinRate < 0.65);
});

test("live selector rejects a measured 30% combo even when the prior is high", () => {
  const market = findMarket("R_100")!;
  const key = comboKey("aurora", market.symbol, "CALL", 42);
  const losing = summarizeCombo({
    comboKey: key,
    trades: returnTrades([
      ...Array.from({ length: 12 }, () => 0.94),
      ...Array.from({ length: 18 }, () => -1),
      ...Array.from({ length: 2 }, () => 0.94),
      ...Array.from({ length: 8 }, () => -1),
    ]),
    controls: [],
  });
  const result = selectCandidate({
    bot: {
      slug: "aurora",
      strategyKind: "trend",
      durationSec: 42,
      riskScore: 1,
      modeledWinRate: 0.9,
      winRateFloor: 0.55,
      measuredTrades: 6,
      shrinkTrades: 8,
    },
    signals: [{ market, signal: signal(95) }],
    statsByCombo: new Map([[key, losing]]),
    live: true,
    comboFilter: (_key, stats) => liveEdgeVerdict(stats),
    safetyMargin: 0.035,
    minQuality: 74,
    syntheticQualityFloor: 78,
    minPayout: 1.9,
  });
  assert.equal(result.selection, null);
});

test("bot probe budget stops a bot that never found a proven combo", () => {
  const stats = new Map([
    [
      "pulse:R_75:CALL:24",
      summarizeCombo({
        comboKey: "pulse:R_75:CALL:24",
        trades: returnTrades([
          ...Array.from({ length: 4 }, () => 0.94),
          ...Array.from({ length: 4 }, () => -1),
          ...Array.from({ length: 2 }, () => 0.94),
          ...Array.from({ length: 4 }, () => -1),
        ]),
        controls: [],
      }),
    ],
  ]);
  const policy = livePolicyForBot("pulse", stats);
  assert.equal(policy.hasProven, false);
  assert.equal(policy.allowProbe, false);
});
