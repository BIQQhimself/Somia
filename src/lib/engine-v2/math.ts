export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const round = (value: number, decimals = 2) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

export const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

export function stdev(values: number[]) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

export function normalCdf(value: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(value));
  const d = 0.3989423 * Math.exp((-value * value) / 2);
  const probability =
    d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return value > 0 ? 1 - probability : probability;
}

export function twoSidedPValue(z: number) {
  return clamp(2 * (1 - normalCdf(Math.abs(z))), 0, 1);
}

export function payoutBreakeven(payoutMultiplier: number) {
  if (!Number.isFinite(payoutMultiplier) || payoutMultiplier <= 1) return 1;
  return 1 / payoutMultiplier;
}

export function wilsonInterval(wins: number, total: number, z = 1.96) {
  if (total <= 0) return { lower: 0, upper: 1, center: 0 };
  const p = wins / total;
  const denominator = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denominator;
  const margin =
    (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denominator;
  return { lower: clamp(center - margin, 0, 1), upper: clamp(center + margin, 0, 1), center };
}

export function expectancyInterval(values: number[]) {
  if (!values.length) return { mean: 0, lower: 0, upper: 0, sd: 0 };
  const average = mean(values);
  const sd = stdev(values);
  const standardError = values.length > 1 ? sd / Math.sqrt(values.length) : 0;
  return {
    mean: average,
    lower: average - 1.96 * standardError,
    upper: average + 1.96 * standardError,
    sd,
  };
}

export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussianFrom(random: () => number) {
  let u = 0;
  let v = 0;
  while (u === 0) u = random();
  while (v === 0) v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
