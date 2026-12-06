import { expectancyInterval, mean, round, twoSidedPValue } from "./math";
import { MIN_WIN_RATE } from "./policy";
import type { AnalyticsTrade, ComboStats, ControlTrade, GateDecision } from "./types";

export function analyticsComboKey(trade: Pick<AnalyticsTrade, "botSlug" | "symbol" | "contractType" | "durationSec">) {
  return `${trade.botSlug}:${trade.symbol}:${trade.contractType}:${trade.durationSec}`;
}

function maxDrawdown(values: number[]) {
  let peak = 0;
  let worst = 0;
  let running = 0;
  for (const value of values) {
    running += value;
    peak = Math.max(peak, running);
    worst = Math.max(worst, peak - running);
  }
  return round(worst, 2);
}

function welchPValue(a: number[], b: number[]) {
  if (a.length < 2 || b.length < 2) return 1;
  const meanA = mean(a);
  const meanB = mean(b);
  const varianceA = a.reduce((sum, value) => sum + (value - meanA) ** 2, 0) / (a.length - 1);
  const varianceB = b.reduce((sum, value) => sum + (value - meanB) ** 2, 0) / (b.length - 1);
  const standardError = Math.sqrt(varianceA / a.length + varianceB / b.length);
  if (!standardError) return meanA === meanB ? 1 : 0;
  return twoSidedPValue((meanA - meanB) / standardError);
}

export function summarizeCombo(input: {
  comboKey: string;
  trades: AnalyticsTrade[];
  controls: ControlTrade[];
  outOfSamplePassed?: boolean;
}): ComboStats {
  const trades = input.trades.filter((trade) => !trade.control);
  const returns = trades.map((trade) => (trade.stake > 0 ? trade.pnl / trade.stake : 0));
  const wins = trades.filter((trade) => trade.outcome === "win");
  const losses = trades.filter((trade) => trade.outcome === "loss");
  const intervals = expectancyInterval(returns);
  const controlReturns = input.controls.map((trade) => (trade.stake > 0 ? trade.pnl / trade.stake : 0));
  const recentWindow = Math.min(50, Math.max(10, Math.ceil(returns.length * 0.2)));
  const recent = returns.slice(-recentWindow);
  const recentInterval = expectancyInterval(recent);
  const grossWins = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLosses = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
  const pValue = welchPValue(returns, controlReturns);

  return {
    comboKey: input.comboKey,
    trades: trades.length,
    wins: wins.length,
    winRate: trades.length ? wins.length / trades.length : 0,
    avgWin: wins.length ? round(mean(wins.map((trade) => trade.pnl)), 2) : 0,
    avgLoss: losses.length ? round(mean(losses.map((trade) => trade.pnl)), 2) : 0,
    expectancy: round(intervals.mean, 5),
    expectancyLowerBound: round(intervals.lower, 5),
    expectancyUpperBound: round(intervals.upper, 5),
    profitFactor: grossLosses > 0 ? round(grossWins / grossLosses, 2) : grossWins > 0 ? 99 : 0,
    maxDrawdown: maxDrawdown(trades.map((trade) => trade.pnl)),
    recentTrades: recent.length,
    recentExpectancy: round(recentInterval.mean, 5),
    recentLowerBound: round(recentInterval.lower, 5),
    controlTrades: input.controls.length,
    controlWinRate: input.controls.length
      ? input.controls.filter((trade) => trade.outcome === "win").length / input.controls.length
      : 0,
    controlExpectancy: round(mean(controlReturns), 5),
    controlPValue: round(pValue, 5),
    outOfSamplePassed: Boolean(input.outOfSamplePassed),
    lastTradeAt: trades.length ? Math.max(...trades.map((trade) => trade.closedAt)) : null,
  };
}

export function evaluateGate(stats: ComboStats): GateDecision {
  const reasons: string[] = [];
  if (stats.trades < 500) reasons.push(`needs 500 demo trades (${stats.trades})`);
  if (stats.winRate < MIN_WIN_RATE) {
    reasons.push(`win rate is below the ${(MIN_WIN_RATE * 100).toFixed(1)}% floor`);
  }
  if (stats.expectancyLowerBound <= 0) reasons.push("95% expectancy lower bound is not above zero");
  if (stats.profitFactor <= 1.05) reasons.push("profit factor is not above 1.05");
  if (stats.controlTrades < 100) reasons.push(`needs 100 control trades (${stats.controlTrades})`);
  if (stats.controlPValue >= 0.05) reasons.push("does not beat the random control with p<0.05");
  if (stats.controlExpectancy >= stats.expectancy) reasons.push("expectancy does not exceed the control");
  if (!stats.outOfSamplePassed) reasons.push("out-of-sample validation has not passed");
  if (stats.recentTrades < 50 || stats.recentExpectancy <= 0) {
    reasons.push("recent performance has decayed or has too little evidence");
  }
  return { comboKey: stats.comboKey, eligible: reasons.length === 0, reasons, stats };
}

export function buildAnalytics(input: {
  trades: AnalyticsTrade[];
  controls: ControlTrade[];
  outOfSampleCombos?: Set<string>;
}) {
  const combos = new Map<string, { trades: AnalyticsTrade[]; controls: ControlTrade[] }>();
  for (const trade of input.trades) {
    if (trade.control) continue;
    const key = analyticsComboKey(trade);
    const group = combos.get(key) ?? { trades: [], controls: [] };
    group.trades.push(trade);
    combos.set(key, group);
  }
  for (const control of input.controls) {
    const group = combos.get(control.comboKey) ?? { trades: [], controls: [] };
    group.controls.push(control);
    combos.set(control.comboKey, group);
  }
  return [...combos.entries()].map(([key, group]) => {
    const stats = summarizeCombo({
      comboKey: key,
      trades: group.trades,
      controls: group.controls,
      outOfSamplePassed: input.outOfSampleCombos?.has(key) ?? false,
    });
    return { ...stats, gate: evaluateGate(stats) };
  });
}

export function statsForCombo(stats: ComboStats[]) {
  return new Map(stats.map((item) => [item.comboKey, item]));
}
