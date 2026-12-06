import { correlationGroup } from "./markets";
import { clampPayoutFloor, MIN_WIN_PAYOUT, MIN_WIN_RATE } from "./policy";
import { clamp, round } from "./math";
import type { RiskDecision, RiskRequest, RiskSettings } from "./types";

export const HARD_CAPS = {
  minStake: 0.35,
  maxStakePerTrade: 50,
  maxStakePct: 0.03,
  maxConcurrentTrades: 5,
  maxExposurePct: 0.12,
  maxDailyLossPct: 0.17,
  maxSyntheticExposurePct: 0.4,
  maxCorrelatedTrades: 2,
  minPayout: MIN_WIN_PAYOUT,
  minWinRate: MIN_WIN_RATE,
} as const;

export const DEFAULT_RISK_SETTINGS: RiskSettings = {
  stakeMode: "fixed",
  stakeValue: 2,
  dailyLossLimitPct: 0.05,
  maxStakePerTrade: 10,
  maxConcurrentTrades: HARD_CAPS.maxConcurrentTrades,
  maxExposurePct: 0.1,
  minPayout: MIN_WIN_PAYOUT,
};

export function normalizeRiskSettings(input: Partial<RiskSettings>): RiskSettings {
  const mode = input.stakeMode === "percent" ? "percent" : "fixed";
  const stakeValue =
    mode === "percent"
      ? clamp(Number(input.stakeValue) || 0.01, 0.001, HARD_CAPS.maxStakePct)
      : clamp(Number(input.stakeValue) || DEFAULT_RISK_SETTINGS.stakeValue, HARD_CAPS.minStake, HARD_CAPS.maxStakePerTrade);
  return {
    stakeMode: mode,
    stakeValue: round(stakeValue, mode === "percent" ? 4 : 2),
    dailyLossLimitPct: clamp(
      Number(input.dailyLossLimitPct) || DEFAULT_RISK_SETTINGS.dailyLossLimitPct,
      0.01,
      HARD_CAPS.maxDailyLossPct
    ),
    maxStakePerTrade: clamp(
      Number(input.maxStakePerTrade) || HARD_CAPS.maxStakePerTrade,
      HARD_CAPS.minStake,
      HARD_CAPS.maxStakePerTrade
    ),
    maxConcurrentTrades: Math.round(
      clamp(Number(input.maxConcurrentTrades) || HARD_CAPS.maxConcurrentTrades, 1, HARD_CAPS.maxConcurrentTrades)
    ),
    maxExposurePct: clamp(
      Number(input.maxExposurePct) || HARD_CAPS.maxExposurePct,
      0.01,
      HARD_CAPS.maxExposurePct
    ),
    minPayout: clampPayoutFloor(input.minPayout),
  };
}

export function baseStakeFor(settings: RiskSettings, balance: number) {
  const raw = settings.stakeMode === "percent" ? balance * settings.stakeValue : settings.stakeValue;
  return round(Math.max(0, raw), 2);
}

export function dailyLossLimitAmount(balance: number, settings: RiskSettings) {
  return round(balance * Math.min(settings.dailyLossLimitPct, HARD_CAPS.maxDailyLossPct), 2);
}

export type DrawdownThresholds = { soft: number; hard: number; pause: number };

/**
 * Levels 1-2 reduce size; level 3 is a one-time cool-off. A pause marker means
 * this drawdown episode already paused, so it resumes at level 2 instead of
 * pausing forever.
 */
export function drawdownGuardLevel(
  drawdown: number,
  thresholds: DrawdownThresholds,
  scale: number,
  cooledOff: boolean
) {
  const value = Math.max(0, drawdown);
  if (value >= thresholds.pause * scale) return cooledOff ? 2 : 3;
  if (value >= thresholds.hard * scale) return 2;
  if (value >= thresholds.soft * scale) return 1;
  return 0;
}

export function dailyLossLimitReached(input: { balance: number; dailyPnl: number; settings: RiskSettings }) {
  return input.dailyPnl <= -dailyLossLimitAmount(input.balance, input.settings);
}

export function resolveStake(input: RiskRequest) {
  const settings = normalizeRiskSettings(input.settings);
  const base = input.baseStake > 0 ? input.baseStake : baseStakeFor(settings, input.balance);
  const qualityFactor = clamp(0.78 + input.quality / 500, 0.78, 1.06);
  const volatilityFactor = clamp(
    1 / (1 + Math.abs(Math.log(Math.max(input.volatility, 1e-9) / 0.0008)) * 0.6),
    0.75,
    1.05
  );
  const guardFactor = [1, 0.7, 0.45, 0][clamp(Math.round(input.guardLevel), 0, 3)] ?? 0.45;
  const lossFactor = clamp(1 - Math.max(0, input.consecutiveLosses) * 0.12, 0.55, 1);
  const ceiling = Math.min(
    settings.maxStakePerTrade,
    HARD_CAPS.maxStakePerTrade,
    input.balance * HARD_CAPS.maxStakePct
  );
  const stake = round(base * qualityFactor * volatilityFactor * guardFactor * lossFactor, 2);
  return { stake: clamp(stake, 0, ceiling), ceiling };
}

export function checkRiskCaps(input: RiskRequest, stake: number): RiskDecision {
  const settings = normalizeRiskSettings(input.settings);
  const reasons: string[] = [];
  const openExposure = input.openPositions.reduce((sum, position) => sum + position.stake, 0);
  const exposureAfter = round(openExposure + stake, 2);
  const maxExposure = round(input.balance * settings.maxExposurePct, 2);
  const correlation = correlationGroup(input.candidate.market.symbol);
  const correlatedCount = input.openPositions.filter(
    (position) => position.correlationGroup === correlation
  ).length;
  const syntheticExposure = input.openPositions
    .filter((position) => position.symbol.startsWith("R_") || position.symbol.startsWith("BOOM") || position.symbol.startsWith("CRASH"))
    .reduce((sum, position) => sum + position.stake, 0);

  if (input.guardLevel >= 3) reasons.push("Risk Guard pause is active");
  if (dailyLossLimitReached(input)) reasons.push("daily loss limit reached; trading stops until tomorrow");
  if (stake < HARD_CAPS.minStake) reasons.push(`stake below the ${HARD_CAPS.minStake} minimum`);
  if (stake > settings.maxStakePerTrade) reasons.push("stake above your per-trade cap");
  if (stake > HARD_CAPS.maxStakePerTrade) reasons.push("stake above the hard server cap");
  if (input.openPositions.length >= settings.maxConcurrentTrades) reasons.push("max concurrent trades reached");
  if (exposureAfter > maxExposure) reasons.push("total exposure cap would be exceeded");
  if (correlatedCount >= HARD_CAPS.maxCorrelatedTrades) reasons.push("correlation guard: too many trades in this market group");
  if (
    input.candidate.market.synthetic &&
    syntheticExposure + stake > input.balance * HARD_CAPS.maxSyntheticExposurePct
  ) {
    reasons.push("synthetic allocation cap reached");
  }
  if (input.candidate.estimatedExpectancy <= 0) reasons.push("candidate expectancy is not positive");
  if (input.candidate.payout < HARD_CAPS.minPayout) reasons.push("payout below the platform floor");
  if (input.candidate.payout < settings.minPayout) reasons.push("payout below this bot's floor");
  const minWinRate = input.minWinRate ?? HARD_CAPS.minWinRate;
  if (input.candidate.estimatedWinRate < minWinRate) {
    reasons.push(`estimated win rate below the ${(minWinRate * 100).toFixed(1)}% floor`);
  }

  if (reasons.length) return { allowed: false, stake: 0, reasons, exposureAfter };
  return { allowed: true, stake, reasons: [], exposureAfter };
}

export function decideRisk(input: RiskRequest): RiskDecision {
  const { stake } = resolveStake(input);
  return checkRiskCaps(input, stake);
}

export function correlationFor(symbol: string) {
  return correlationGroup(symbol);
}
