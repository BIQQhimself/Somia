import {
  getValidatedCombos,
  listAnalyticsTrades,
  listControlTrades,
} from "@/lib/db";
import { buildAnalytics, evaluateGate, statsForCombo } from "./analytics";
import type { ComboStats } from "./types";

export type AnalyticsEnvironment = "practice" | "demo" | "real";

export function analyticsForEnvironment(environment: AnalyticsEnvironment) {
  const trades = listAnalyticsTrades().filter((trade) => trade.environment === environment);
  const controls = listControlTrades(environment);
  return buildAnalytics({
    trades,
    controls,
    outOfSampleCombos: getValidatedCombos(),
  });
}

export function statsMapFor(environment: AnalyticsEnvironment) {
  return statsForCombo(analyticsForEnvironment(environment) as ComboStats[]);
}

export function gateForCombo(comboKey: string, environment: AnalyticsEnvironment = "demo") {
  const stats = analyticsForEnvironment(environment).find((item) => item.comboKey === comboKey);
  if (!stats) {
    return evaluateGate({
      comboKey,
      trades: 0,
      wins: 0,
      winRate: 0,
      avgWin: 0,
      avgLoss: 0,
      expectancy: 0,
      expectancyLowerBound: 0,
      expectancyUpperBound: 0,
      profitFactor: 0,
      maxDrawdown: 0,
      recentTrades: 0,
      recentExpectancy: 0,
      recentLowerBound: 0,
      controlTrades: 0,
      controlWinRate: 0,
      controlExpectancy: 0,
      controlPValue: 1,
      outOfSamplePassed: false,
      lastTradeAt: null,
    });
  }
  return evaluateGate(stats);
}

export function hasValidatedComboForBot(botSlug: string) {
  return analyticsForEnvironment("demo").some(
    (item) => item.comboKey.startsWith(`${botSlug}:`) && item.gate.eligible
  );
}
