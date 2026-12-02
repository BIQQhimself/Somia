import type { Direction, Tick } from "./types";

export function randomDirection(direction: Direction, random: () => number): Direction {
  if (direction === "Even" || direction === "Odd") return random() < 0.5 ? "Even" : "Odd";
  return random() < 0.5 ? "Up" : "Down";
}

export function controlOutcome(input: {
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

export function exitTickAt(ticks: Tick[], closesAt: number) {
  return ticks.find((tick) => tick.epoch * 1000 >= closesAt) ?? ticks[ticks.length - 1] ?? null;
}
