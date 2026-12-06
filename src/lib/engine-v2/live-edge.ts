import type { ComboStats } from "./types";

export const LIVE_PROBE_TRADES = 6;
export const LIVE_SMALL_SAMPLE = 10;
export const LIVE_MIN_WIN_RATE = 0.6;
export const LIVE_MIN_PROFIT_FACTOR = 1.05;

export type LiveEdgeVerdict = {
  allowed: boolean;
  probe: boolean;
  reason: string;
  trades: number;
  winRate: number;
};

/**
 * Deriv contracts are close to random at a fixed 1.9x payout. A combo only
 * earns real money after it has shown a positive measured record, so the live
 * path starts with a tiny probe, then blocks anything that fails the sample.
 */
export function liveEdgeVerdict(stats: ComboStats | undefined): LiveEdgeVerdict {
  if (!stats || stats.trades === 0) {
    return { allowed: true, probe: true, reason: "no measured history; probe only", trades: 0, winRate: 0 };
  }

  const trades = stats.trades;
  const winRate = stats.winRate;

  if (trades < 3) {
    return {
      allowed: true,
      probe: true,
      reason: `probe ${trades}/${LIVE_PROBE_TRADES}`,
      trades,
      winRate,
    };
  }

  if (trades < LIVE_SMALL_SAMPLE) {
    const allowed = winRate >= 0.5 && stats.expectancy > 0;
    return {
      allowed,
      probe: true,
      reason: allowed
        ? `small sample positive (${(winRate * 100).toFixed(1)}% over ${trades})`
        : `small sample failed (${(winRate * 100).toFixed(1)}% over ${trades})`,
      trades,
      winRate,
    };
  }

  const reasons: string[] = [];
  if (winRate < LIVE_MIN_WIN_RATE) reasons.push(`win rate ${(winRate * 100).toFixed(1)}% < 60%`);
  if (stats.expectancy <= 0) reasons.push("overall expectancy is not positive");
  if (stats.recentExpectancy <= 0) reasons.push("recent expectancy is not positive");
  if (stats.profitFactor <= LIVE_MIN_PROFIT_FACTOR) reasons.push("profit factor is too thin");

  return {
    allowed: reasons.length === 0,
    probe: false,
    reason: reasons.length ? reasons.join("; ") : `measured edge (${(winRate * 100).toFixed(1)}% over ${trades})`,
    trades,
    winRate,
  };
}

export function livePolicyForBot(botSlug: string, statsByCombo: Map<string, ComboStats>) {
  let totalTrades = 0;
  let hasProven = false;
  for (const [key, stats] of statsByCombo) {
    if (!key.startsWith(`${botSlug}:`)) continue;
    totalTrades += stats.trades;
    const verdict = liveEdgeVerdict(stats);
    if (verdict.allowed && !verdict.probe) hasProven = true;
  }
  return {
    allowProbe: totalTrades < LIVE_PROBE_TRADES,
    hasProven,
    totalTrades,
  };
}
