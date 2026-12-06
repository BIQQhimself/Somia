import assert from "node:assert/strict";
import test from "node:test";
import { emotionForRun } from "../src/lib/emotion";
import type { RunDTO } from "../src/lib/types";

function run(overrides: Partial<RunDTO> = {}): RunDTO {
  return {
    id: "run_test",
    botSlug: "aurora",
    status: "running",
    riskTier: "Balanced",
    minPayout: 1.9,
    executionMode: "simulated",
    derivAccountId: null,
    derivAccountType: null,
    stake: 2,
    pnl: 0,
    wins: 0,
    losses: 0,
    trades: 0,
    winRate: 0,
    peakPnl: 0,
    maxDrawdown: 0,
    riskLevel: 0,
    guard: { level: 0, active: false, factor: 1, label: "Clear", detail: "", paused: false },
    equity: [],
    startedAt: 1,
    lastTradeAt: null,
    lastTrade: null,
    nextTradeIn: 0,
    symbol: "R_10",
    marketLabel: "Volatility 10",
    contractType: "CALL",
    quote: null,
    openTrade: null,
    openTradeDetail: null,
    ...overrides,
  };
}

test("open contracts show the live emotion", () => {
  const value = run({
    openTrade: {
      direction: "Up",
      stake: 2,
      entryPrice: 100,
      closesAt: 2,
      closesIn: 30,
      reason: null,
      quality: 80,
      partial: false,
      partialReason: null,
    },
  });
  assert.equal(emotionForRun(value), "open");
});

test("recent wins and losses show their result emotion", () => {
  const now = 1_000_000;
  assert.equal(
    emotionForRun(
      run({ lastTrade: { outcome: "win", pnl: 2, closedAt: now - 1_000 } }),
      now
    ),
    "won"
  );
  assert.equal(
    emotionForRun(
      run({ lastTrade: { outcome: "loss", pnl: -2, closedAt: now - 1_000 } }),
      now
    ),
    "lost"
  );
});

test("old results settle into idle or a cautious stopped state", () => {
  const now = 1_000_000;
  assert.equal(
    emotionForRun(
      run({ lastTrade: { outcome: "win", pnl: 2, closedAt: now - 60_000 } }),
      now
    ),
    "idle"
  );
  assert.equal(
    emotionForRun(
      run({
        status: "stopped",
        lastTrade: { outcome: "loss", pnl: -2, closedAt: now - 60_000 },
      }),
      now
    ),
    "cautious"
  );
  assert.equal(emotionForRun(run({ status: "stopped" }), now), "sleeping");
});

test("risk guard upgrades the expression before the next trade", () => {
  assert.equal(
    emotionForRun(run({ guard: { level: 2, active: true, factor: 0.45, label: "Shield", detail: "", paused: false } })),
    "cautious"
  );
});
