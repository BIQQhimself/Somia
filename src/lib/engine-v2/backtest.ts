import { expectancyInterval, round } from "./math";
import { generateSignal } from "./strategies";
import type { ContractType, Direction, StrategyKind, Tick } from "./types";

export type BacktestConfig = {
  strategyKind: StrategyKind;
  contractType: ContractType;
  durationSec: number;
  payout: number;
  entryEveryTicks?: number;
  latencyTicks?: number;
  slippageBps?: number;
  minQuality?: number;
};

export type BacktestTrade = {
  direction: Direction;
  entryIndex: number;
  exitIndex: number;
  entryPrice: number;
  exitPrice: number;
  win: boolean;
  pnl: number;
};

export type BacktestWindow = {
  trades: number;
  wins: number;
  winRate: number;
  expectancy: number;
  expectancyLowerBound: number;
  profitFactor: number;
  maxDrawdown: number;
};

function outcomeFor(input: {
  direction: Direction;
  entryPrice: number;
  exitPrice: number;
  exitDigit: number;
  payout: number;
  stake: number;
}) {
  const win =
    input.direction === "Up"
      ? input.exitPrice > input.entryPrice
      : input.direction === "Down"
        ? input.exitPrice < input.entryPrice
        : input.direction === "Even"
          ? input.exitDigit % 2 === 0
          : input.exitDigit % 2 === 1;
  return { win, pnl: win ? input.stake * (input.payout - 1) : -input.stake };
}

export function summarizeBacktest(trades: BacktestTrade[]): BacktestWindow {
  const returns = trades.map((trade) => trade.pnl);
  const interval = expectancyInterval(returns);
  const wins = trades.filter((trade) => trade.win);
  const losses = trades.filter((trade) => !trade.win);
  const grossWins = wins.reduce((sum, trade) => sum + trade.pnl, 0);
  const grossLosses = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
  let peak = 0;
  let running = 0;
  let worst = 0;
  for (const trade of trades) {
    running += trade.pnl;
    peak = Math.max(peak, running);
    worst = Math.max(worst, peak - running);
  }
  return {
    trades: trades.length,
    wins: wins.length,
    winRate: trades.length ? wins.length / trades.length : 0,
    expectancy: round(interval.mean, 5),
    expectancyLowerBound: round(interval.lower, 5),
    profitFactor: grossLosses > 0 ? round(grossWins / grossLosses, 2) : grossWins > 0 ? 99 : 0,
    maxDrawdown: round(worst, 2),
  };
}

export function backtestWindow(ticks: Tick[], config: BacktestConfig): BacktestTrade[] {
  const entryEvery = Math.max(1, config.entryEveryTicks ?? 5);
  const latency = Math.max(0, config.latencyTicks ?? 1);
  const slippage = (config.slippageBps ?? 2) / 10_000;
  const minQuality = config.minQuality ?? 70;
  const trades: BacktestTrade[] = [];

  for (let index = 60; index < ticks.length - latency - 2; index += entryEvery) {
    const window = ticks.slice(0, index + 1);
    const signal = generateSignal(config.strategyKind, window);
    if (!signal || signal.quality < minQuality) continue;
    const entryIndex = index + latency;
    const entryTick = ticks[entryIndex];
    if (!entryTick) break;
    const durationTicks =
      config.contractType === "DIGITEVEN" || config.contractType === "DIGITODD"
        ? 1
        : Math.max(1, Math.round(config.durationSec));
    const exitIndex = Math.min(ticks.length - 1, entryIndex + durationTicks);
    if (exitIndex <= entryIndex) break;
    const exitTick = ticks[exitIndex];
    const entryPrice =
      signal.direction === "Up"
        ? entryTick.quote * (1 + slippage)
        : signal.direction === "Down"
          ? entryTick.quote * (1 - slippage)
          : entryTick.quote;
    const result = outcomeFor({
      direction: signal.direction,
      entryPrice,
      exitPrice: exitTick.quote,
      exitDigit: exitTick.digit,
      payout: config.payout,
      stake: 1,
    });
    trades.push({
      direction: signal.direction,
      entryIndex,
      exitIndex,
      entryPrice,
      exitPrice: exitTick.quote,
      win: result.win,
      pnl: result.pnl,
    });
    index = exitIndex;
  }
  return trades;
}

export function walkForwardBacktest(ticks: Tick[], config: BacktestConfig) {
  if (ticks.length < 240) {
    return {
      folds: [] as BacktestWindow[],
      test: summarizeBacktest([]),
      outOfSamplePassed: false,
      reason: "not enough historical ticks",
    };
  }
  const folds: BacktestWindow[] = [];
  const testTrades: BacktestTrade[] = [];
  const foldSize = Math.floor(ticks.length / 4);
  for (let fold = 1; fold < 4; fold++) {
    const trainEnd = fold * foldSize;
    const testEnd = Math.min(ticks.length, trainEnd + foldSize);
    const train = ticks.slice(Math.max(0, trainEnd - foldSize * 2), trainEnd);
    const test = ticks.slice(trainEnd, testEnd);
    if (train.length < 120 || test.length < 60) continue;
    const testWindowTrades = backtestWindow(test, config);
    folds.push(summarizeBacktest(testWindowTrades));
    testTrades.push(...testWindowTrades);
  }
  const test = summarizeBacktest(testTrades);
  const positiveFolds = folds.filter((fold) => fold.trades >= 5 && fold.expectancy > 0).length;
  const outOfSamplePassed =
    test.trades >= 30 &&
    test.expectancyLowerBound > 0 &&
    test.profitFactor > 1.05 &&
    positiveFolds >= 2;
  return {
    folds,
    test,
    outOfSamplePassed,
    reason: outOfSamplePassed
      ? "walk-forward test passed"
      : "walk-forward test did not clear the out-of-sample bar",
  };
}
