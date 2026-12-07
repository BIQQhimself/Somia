import assert from "node:assert/strict";
import test from "node:test";
import { signShareToken, verifyShareToken } from "../src/lib/crypto";
import { buildShareChart } from "../src/lib/share-chart";
import { shareCodeFromReference, shareReference, shortSharePath } from "../src/lib/share-reference";

test("share tokens round-trip and reject tampering", () => {
  const token = signShareToken("tr_test_share_1");
  assert.equal(verifyShareToken(token), "tr_test_share_1");
  assert.equal(verifyShareToken(`${token}x`), null);
  assert.equal(verifyShareToken("tr_test_share_1.deadbeef"), null);
  assert.equal(verifyShareToken("not-a-trade.deadbeef"), null);
});

test("share references are short, stable and barcode-friendly", () => {
  const token = signShareToken("tr_test_share_ref");
  assert.equal(shareReference(token), shareReference(token));
  assert.match(shareReference(token), /^SOM-[A-Z0-9]{8}$/);
  assert.equal(shareCodeFromReference(shareReference(token)), shareReference(token).slice(4));
  assert.match(shortSharePath(shareReference(token)), /^\/s\/[A-Z0-9]{8}$/);
});

test("share chart anchors the entry and exit candles", () => {
  const chart = buildShareChart({
    tradeId: "tr_test_share_2",
    entryPrice: 1000,
    exitPrice: 1012.5,
    openedAt: Date.UTC(2026, 0, 1, 0, 0, 0),
    closedAt: Date.UTC(2026, 0, 1, 0, 0, 20),
    decimals: 2,
  });

  assert.equal(chart.candles[chart.entryIndex].close, 1000);
  assert.equal(chart.candles[chart.exitIndex].close, 1012.5);
  assert.ok(chart.exitIndex > chart.entryIndex);
  assert.ok(chart.candles.length > chart.exitIndex);

  for (let index = 0; index < chart.candles.length; index += 1) {
    const candle = chart.candles[index];
    assert.ok(candle.high >= Math.max(candle.open, candle.close));
    assert.ok(candle.low <= Math.min(candle.open, candle.close));
    if (index > 0) assert.ok(candle.time > chart.candles[index - 1].time);
  }
});

test("share chart is deterministic for the same trade", () => {
  const input = {
    tradeId: "tr_test_share_3",
    entryPrice: 2716.845,
    exitPrice: 2719.1,
    openedAt: 1_700_000_000_000,
    closedAt: 1_700_000_032_000,
    decimals: 3,
  };
  assert.deepEqual(buildShareChart(input), buildShareChart(input));
});
