export const MIN_WIN_PAYOUT = 1.9;
export const MIN_WIN_RATE = 0.787;
export const MIN_LIVE_WIN_RATE = 0.55;
export const LIVE_PRIOR_WIN_RATE = 0.58;
export const MAX_WIN_RATE = 0.95;

export function clampPayoutFloor(value?: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return MIN_WIN_PAYOUT;
  return Math.round(Math.max(MIN_WIN_PAYOUT, numeric) * 100) / 100;
}

export function clampWinRateFloor(value?: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return MIN_WIN_RATE;
  return Math.min(MAX_WIN_RATE, Math.max(MIN_WIN_RATE, numeric));
}

export function clampLiveWinRateFloor(value?: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return MIN_LIVE_WIN_RATE;
  return Math.min(0.9, Math.max(0.5, numeric));
}
