export type ShareCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type ShareChart = {
  candles: ShareCandle[];
  entryIndex: number;
  exitIndex: number;
  decimals: number;
};

function seedFrom(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let value = seed;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function roundPrice(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function buildShareChart(input: {
  tradeId: string;
  entryPrice: number;
  exitPrice: number;
  openedAt: number;
  closedAt: number;
  volatility?: number;
  decimals?: number;
}): ShareChart {
  const decimals = input.decimals ?? 2;
  const entryTime = Math.floor(input.openedAt / 1000);
  const exitTime = Math.max(entryTime + 4, Math.floor(input.closedAt / 1000));
  const duration = exitTime - entryTime;
  const step = Math.max(1, Math.round(duration / 26));
  const before = 24;
  const after = 18;
  const entryIndex = before;
  const exitIndex = before + Math.max(6, Math.round(duration / step));
  const count = exitIndex + after;
  const start = entryTime - before * step;

  const random = mulberry32(seedFrom(input.tradeId));
  const price = Math.max(Math.abs(input.entryPrice), 10 ** -decimals);
  const movement = Math.max(price * (input.volatility ?? 0.0009), 10 ** -decimals * 6);
  const path = new Array<number>(count);

  let cursor = input.entryPrice;
  for (let index = entryIndex - 1; index >= 0; index -= 1) {
    cursor -= (random() - 0.48) * movement * 1.7;
    path[index] = cursor;
  }
  path[entryIndex] = input.entryPrice;

  const span = Math.max(1, exitIndex - entryIndex);
  for (let index = entryIndex + 1; index <= exitIndex; index += 1) {
    const progress = (index - entryIndex) / span;
    const bridge = input.entryPrice + (input.exitPrice - input.entryPrice) * progress;
    path[index] = bridge + (random() - 0.5) * movement * 1.35;
  }
  path[exitIndex] = input.exitPrice;

  cursor = input.exitPrice;
  for (let index = exitIndex + 1; index < count; index += 1) {
    cursor += (random() - 0.48) * movement * 1.7;
    path[index] = cursor;
  }

  let previous = roundPrice(path[0] ?? input.entryPrice, decimals);
  const candles: ShareCandle[] = [];
  for (let index = 0; index < count; index += 1) {
    const close = roundPrice(path[index] ?? previous, decimals);
    const wick = Math.max(movement * (0.22 + random() * 0.7), 10 ** -decimals * 2);
    const high = roundPrice(Math.max(previous, close) + wick * random(), decimals);
    const low = roundPrice(Math.min(previous, close) - wick * random(), decimals);
    candles.push({
      time: start + index * step,
      open: previous,
      high,
      low,
      close,
    });
    previous = close;
  }

  const entryCandle = candles[entryIndex];
  const exitCandle = candles[exitIndex];
  if (entryCandle) {
    entryCandle.high = Math.max(entryCandle.high, input.entryPrice);
    entryCandle.low = Math.min(entryCandle.low, input.entryPrice);
  }
  if (exitCandle) {
    exitCandle.close = input.exitPrice;
    exitCandle.high = Math.max(exitCandle.high, input.exitPrice);
    exitCandle.low = Math.min(exitCandle.low, input.exitPrice);
  }

  return { candles, entryIndex, exitIndex, decimals };
}
