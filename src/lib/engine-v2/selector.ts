import { contractsForDirection, isMarketOpen } from "./markets";
import { clamp, payoutBreakeven, round } from "./math";
import { clampLiveWinRateFloor, clampPayoutFloor, clampWinRateFloor, MIN_WIN_RATE } from "./policy";
import type {
  Candidate,
  ComboStats,
  ContractType,
  MarketInfo,
  Selection,
  Signal,
  StrategyKind,
} from "./types";

export type BotProfile = {
  slug: string;
  strategyKind: StrategyKind;
  durationSec: number;
  riskScore: number;
  allowedSymbols?: string[];
  durations?: number[];
  minPayout?: number;
  modeledWinRate?: number;
  winRateFloor?: number;
  measuredTrades?: number;
  shrinkTrades?: number;
};

export type MarketSignal = { market: MarketInfo; signal: Signal };

export function comboKey(botSlug: string, symbol: string, contractType: string, durationSec: number) {
  return `${botSlug}:${symbol}:${contractType}:${durationSec}`;
}

export function priorWinRate(
  quality: number,
  modeledWinRate = MIN_WIN_RATE + 0.03,
  winRateFloor = MIN_WIN_RATE
) {
  const numericFloor = Number(winRateFloor);
  const floor = Number.isFinite(numericFloor) ? Math.min(0.95, Math.max(0.5, numericFloor)) : MIN_WIN_RATE;
  const model = clamp(modeledWinRate, floor, 0.96);
  const q = clamp((quality - 60) / 35, 0, 1);
  const low = Math.max(floor, model - 0.025);
  const high = Math.min(0.96, model + 0.06);
  return clamp(low + q * (high - low), floor, 0.96);
}

export function estimateWinRate(
  signal: Signal,
  stats: ComboStats | undefined,
  options?: {
    modeledWinRate?: number;
    winRateFloor?: number;
    measuredTrades?: number;
    shrinkTrades?: number;
  }
) {
  const floor = options?.winRateFloor !== undefined ? options.winRateFloor : clampWinRateFloor();
  const minMeasured = options?.measuredTrades ?? 30;
  const prior = priorWinRate(signal.quality, options?.modeledWinRate, floor);
  if (stats && stats.trades >= minMeasured) {
    const measured = clamp(stats.winRate, 0, 1);
    if (options?.shrinkTrades && options.shrinkTrades > 0) {
      const weight = Math.min(0.9, stats.trades / (stats.trades + options.shrinkTrades));
      return { value: clamp(prior * (1 - weight) + measured * weight, 0, 1), source: "measured" as const };
    }
    // Old configs can sit just under the new floor. Re-model those, but never
    // resurrect a combo that has clearly failed in live measurement.
    if (measured >= floor) return { value: measured, source: "measured" as const };
    if (measured < 0.7) return { value: measured, source: "measured" as const };
    return {
      value: prior,
      source: "prior" as const,
    };
  }
  return {
    value: prior,
    source: "prior" as const,
  };
}

function durationOptions(bot: BotProfile, market: MarketInfo, contractType: ContractType) {
  if (contractType === "DIGITEVEN" || contractType === "DIGITODD") {
    return [{ durationSec: 1, durationUnit: "t" as const }];
  }
  const allowed = (bot.durations ?? [bot.durationSec])
    .map((value) => Math.round(value))
    .filter((value) => value >= 5 && value <= 300);
  const unique = [...new Set(allowed)].sort((a, b) => a - b);
  return unique.map((durationSec) => ({ durationSec, durationUnit: "s" as const }));
}

export function buildCandidates(input: {
  bot: BotProfile;
  signals: MarketSignal[];
  statsByCombo: Map<string, ComboStats>;
  now?: number;
  maxDurationSec?: number;
  minPayout?: number;
  live?: boolean;
  comboFilter?: (comboKey: string, stats: ComboStats | undefined) => { allowed: boolean; reason?: string };
}) {
  const now = input.now ?? Date.now();
  const maxDurationSec = input.maxDurationSec ?? 300;
  const minPayout = clampPayoutFloor(input.minPayout ?? input.bot.minPayout);
  const winRateFloor = input.live
    ? clampLiveWinRateFloor(input.bot.winRateFloor)
    : clampWinRateFloor(input.bot.winRateFloor);
  const candidates: Candidate[] = [];
  const reasons: string[] = [];

  for (const { market, signal } of input.signals) {
    if (input.bot.allowedSymbols?.length && !input.bot.allowedSymbols.includes(market.symbol)) {
      reasons.push(`${market.label}: outside ${input.bot.slug} specialist markets`);
      continue;
    }
    if (!isMarketOpen(market, new Date(now))) {
      reasons.push(`${market.label}: market closed`);
      continue;
    }
    const contracts = contractsForDirection(signal.direction, market.contracts).filter(
      (contract) => contract !== "MULTUP" && contract !== "MULTDOWN"
    );
    if (!contracts.length) {
      reasons.push(`${market.label}: no supported contract for ${signal.direction}`);
      continue;
    }

    for (const contractType of contracts) {
      const payout = market.payouts[contractType] ?? (contractType.startsWith("DIGIT") ? 1.92 : 1.9);
      if (payout < minPayout) {
        reasons.push(`${market.label}: payout ${payout.toFixed(2)}× below the ${minPayout.toFixed(2)}× floor`);
        continue;
      }
      const breakeven = payoutBreakeven(payout);
      for (const duration of durationOptions(input.bot, market, contractType)) {
        if (duration.durationSec > maxDurationSec) {
          reasons.push(`${market.label}: duration above ${maxDurationSec}s cap`);
          continue;
        }
        const key = comboKey(input.bot.slug, market.symbol, contractType, duration.durationSec);
        const stats = input.statsByCombo.get(key);
        const gate = input.comboFilter?.(key, stats);
        if (gate && !gate.allowed) {
          reasons.push(`${key}: ${gate.reason ?? "live edge gate"}`);
          continue;
        }
        const estimate = estimateWinRate(signal, stats, {
          modeledWinRate: input.bot.modeledWinRate,
          winRateFloor,
          measuredTrades: input.bot.measuredTrades,
          shrinkTrades: input.bot.shrinkTrades,
        });
        const estimatedExpectancy = round(estimate.value * payout - 1, 5);
        const historicalExpectancy = stats ? round(stats.expectancy, 5) : 0;
        const volatilityTarget =
          input.bot.strategyKind === "reversion"
            ? 0.00018
            : input.bot.strategyKind === "spike"
              ? 0.0004
              : 0.0008;
        const volatilityFit = clamp(
          Math.exp(-Math.abs(Math.log(Math.max(market.volatility, 1e-9) / volatilityTarget)) * 0.7),
          0,
          1
        );
        const syntheticPenalty = market.synthetic ? (stats && stats.trades >= 500 ? 0.02 : 0.08) : 0;
        const durationPenalty = duration.durationSec > 180 ? 0.04 : 0;
        const total = clamp(
          signal.quality / 100 * 0.35 +
            volatilityFit * 0.15 +
            clamp(estimatedExpectancy * 12 + 0.5, 0, 1) * 0.25 +
            clamp(historicalExpectancy * 15 + 0.5, 0, 1) * 0.25 -
            syntheticPenalty -
            durationPenalty,
          0,
          1
        );

        candidates.push({
          market,
          contractType,
          durationSec: duration.durationSec,
          durationUnit: duration.durationUnit,
          signal,
          payout,
          breakevenWinRate: breakeven,
          estimatedWinRate: estimate.value,
          estimateSource: estimate.source,
          estimatedExpectancy,
          sampleTrades: stats?.trades ?? 0,
          score: {
            signalQuality: signal.quality / 100,
            volatilityFit,
            payoutExpectancy: estimatedExpectancy,
            historicalExpectancy,
            syntheticPenalty,
            durationPenalty,
            total,
            reasons: [
              `quality ${signal.quality.toFixed(0)}`,
              `payout ${payout.toFixed(2)} → breakeven ${(breakeven * 100).toFixed(1)}%`,
              `estimate ${(estimate.value * 100).toFixed(1)}% (${estimate.source})`,
              ...(market.synthetic ? ["synthetic: higher evidence required"] : []),
            ],
          },
        });
      }
    }
  }

  return { candidates, reasons };
}

export function selectCandidate(input: {
  bot: BotProfile;
  signals: MarketSignal[];
  statsByCombo: Map<string, ComboStats>;
  now?: number;
  maxDurationSec?: number;
  safetyMargin?: number;
  minQuality?: number;
  syntheticQualityFloor?: number;
  allowedCombos?: Set<string>;
  minPayout?: number;
  live?: boolean;
  comboFilter?: (comboKey: string, stats: ComboStats | undefined) => { allowed: boolean; reason?: string };
}) {
  const { candidates, reasons } = buildCandidates(input);
  const margin = input.safetyMargin ?? 0.012;
  const winRateFloor = input.live
    ? clampLiveWinRateFloor(input.bot.winRateFloor)
    : clampWinRateFloor(input.bot.winRateFloor);
  const eligible: Selection[] = [];

  for (const candidate of candidates) {
    const reasonsForCandidate = [...candidate.score.reasons];
    const syntheticMargin = candidate.market.synthetic ? 0.01 : 0;
    const required = Math.max(candidate.breakevenWinRate + margin + syntheticMargin, winRateFloor);
    if (candidate.signal.quality < (input.minQuality ?? 72 + input.bot.riskScore * 2)) {
      reasonsForCandidate.push("signal below bot quality floor");
      continue;
    }
    if (candidate.market.synthetic && candidate.signal.quality < (input.syntheticQualityFloor ?? 76)) {
      reasonsForCandidate.push("synthetic market needs stronger evidence");
      continue;
    }
    if (candidate.estimatedWinRate < required) {
      reasonsForCandidate.push(
        `estimate ${(candidate.estimatedWinRate * 100).toFixed(1)}% below ${(required * 100).toFixed(1)}% safety line`
      );
      continue;
    }
    if (candidate.estimatedExpectancy <= 0.002) {
      reasonsForCandidate.push("payout-adjusted expectancy too thin");
      continue;
    }
    if (candidate.sampleTrades >= 30 && candidate.score.historicalExpectancy <= 0) {
      reasonsForCandidate.push("measured combo expectancy is not positive");
      continue;
    }
    if (candidate.durationSec > 300 && candidate.score.total < 0.82) {
      reasonsForCandidate.push("long duration needs a clearly stronger score");
      continue;
    }
    const key = comboKey(
      input.bot.slug,
      candidate.market.symbol,
      candidate.contractType,
      candidate.durationSec
    );
    if (input.allowedCombos && !input.allowedCombos.has(key)) {
      reasonsForCandidate.push("combo has not passed the real-trading gate");
      continue;
    }
    eligible.push({
      ...candidate,
      comboKey: key,
      expectedValue: round(candidate.estimatedWinRate * candidate.payout - 1, 5),
      safetyMargin: required - candidate.breakevenWinRate,
    });
  }

  eligible.sort((a, b) => {
    if (Math.abs(a.score.total - b.score.total) < 0.01) {
      return Number(a.market.synthetic) - Number(b.market.synthetic);
    }
    return b.score.total - a.score.total;
  });

  return {
    selection: eligible[0] ?? null,
    candidates: eligible,
    considered: candidates.length,
    reasons,
  };
}
