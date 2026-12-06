import type { Direction, Signal, StrategyKind, Tick } from "./types";
import { clamp, mean, stdev } from "./math";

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

function trendSignal(ticks: Tick[]): Signal | null {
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
    50 + strength * 16 + Math.min(10, (Math.abs(momentum) / atr) * 3) + (spread > atr * 1.1 ? 8 : 0),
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
    strategy: "trend",
    evidence: [`EMA spread ${(spread * 100).toFixed(3)}%`, `Momentum ${(momentum * 100).toFixed(3)}%`],
  };
}

function digitSignal(ticks: Tick[]): Signal | null {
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
    strategy: "digit",
    evidence: [`Digit skew z=${z.toFixed(2)}`, `${majority}/${n} ${direction.toLowerCase()}`],
  };
}

function breakoutSignal(ticks: Tick[]): Signal | null {
  const quotes = ticks.map((tick) => tick.quote);
  const last = quotes[quotes.length - 1];
  const prior = quotes.slice(-52, -18);
  const recent = quotes.slice(-18);
  const atr = atrPct(ticks, 14);
  if (!atr || prior.length < 20 || recent.length < 10) return null;
  const priorRange = (Math.max(...prior) - Math.min(...prior)) / last;
  const recentRange = (Math.max(...recent) - Math.min(...recent)) / last;
  const compression = priorRange > 0 ? recentRange / priorRange : 1;
  if (compression > 1.02) return null;
  const high = Math.max(...quotes.slice(-52, -1));
  const low = Math.min(...quotes.slice(-52, -1));
  const upBreak = last > high * (1 + atr * 0.12);
  const downBreak = last < low * (1 - atr * 0.12);
  if (!upBreak && !downBreak) return null;
  const momentum = (last - quotes[quotes.length - 8]) / last;
  if (upBreak && momentum <= 0) return null;
  if (downBreak && momentum >= 0) return null;
  const extension = upBreak ? (last - high) / last : (low - last) / last;
  if (extension < atr * 0.05) return null;
  const quality = clamp(
    54 +
      Math.max(0, 1 - compression) * 36 +
      Math.min(16, (extension / atr) * 8) +
      Math.min(10, (Math.abs(momentum) / atr) * 4),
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
    strategy: "breakout",
    evidence: [`Compression ${(compression * 100).toFixed(0)}%`, `Extension ${(extension * 100).toFixed(3)}%`],
  };
}

function spikeSignal(ticks: Tick[]): Signal | null {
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
  const quality = clamp(54 + Math.min(32, (stretch / atr) * 14) + 10, 0, 95);
  if (quality < 66) return null;
  return {
    direction: upReversal ? "Down" : "Up",
    quality,
    reason: upReversal
      ? "Spike stretched price up; reversal setup is active."
      : "Spike stretched price down; reversal setup is active.",
    strategy: "spike",
    evidence: [`Stretch ${(stretch * 100).toFixed(3)}%`, `ATR ${(atr * 100).toFixed(3)}%`],
  };
}

function reversionSignal(ticks: Tick[]): Signal | null {
  const quotes = ticks.map((tick) => tick.quote);
  const last = quotes[quotes.length - 1];
  const average = mean(quotes.slice(-28));
  const deviation = stdev(quotes.slice(-28));
  const atr = atrPct(ticks, 14);
  if (!deviation || !atr) return null;
  const z = (last - average) / deviation;
  const fast = ema(quotes.slice(-40), 8);
  const slow = ema(quotes, 34);
  const anchor = ema(quotes, 55);
  const trend = Math.abs(fast - slow) / last;
  const bias = (last - anchor) / last;
  if (Math.abs(z) < 0.2 || trend > atr * 4.5) return null;

  // Pure mean reversion: the stretch itself is the edge.

  const quality = clamp(
    62 + Math.abs(z) * 20 + (1 - trend / (atr * 4.5)) * 6 + 6,
    0,
    96
  );
  if (quality < 72) return null;
  return {
    direction: z > 0 ? "Down" : "Up",
    quality,
    reason:
      z > 0
        ? "Price stretched above its average with trend confirmation; reversion setup is active."
        : "Price stretched below its average with trend confirmation; reversion setup is active.",
    strategy: "reversion",
    evidence: [`Z-score ${z.toFixed(2)}`, `Trend ${(trend * 100).toFixed(3)}%`, `Bias ${(bias * 100).toFixed(3)}%`],
  };
}

export function generateSignal(kind: StrategyKind, ticks: Tick[]): Signal | null {
  if (ticks.length < 60) return null;
  if (kind === "trend") return trendSignal(ticks);
  if (kind === "digit") return digitSignal(ticks);
  if (kind === "breakout") return breakoutSignal(ticks);
  if (kind === "spike") return spikeSignal(ticks);
  return reversionSignal(ticks);
}
