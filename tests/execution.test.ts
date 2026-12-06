import assert from "node:assert/strict";
import test from "node:test";
import { getBot } from "../src/lib/bots";
import { contractTypeFor, durationFor, liveClientOrderId } from "../src/lib/deriv/execution";

test("bot directions map to Deriv contract types", () => {
  assert.equal(contractTypeFor("Up"), "CALL");
  assert.equal(contractTypeFor("Down"), "PUT");
  assert.equal(contractTypeFor("Even"), "DIGITEVEN");
  assert.equal(contractTypeFor("Odd"), "DIGITODD");
});

test("digit bots use one tick while trend bots use seconds", () => {
  const pulse = getBot("pulse");
  const aurora = getBot("aurora");
  assert.ok(pulse && aurora);
  assert.deepEqual(
    durationFor({ ...pulse, strategyKind: "digit" }, { direction: "Even", quality: 70, reason: "", durationSec: 30 }),
    { duration: 1, unit: "t" }
  );
  assert.deepEqual(durationFor(aurora, { direction: "Up", quality: 70, reason: "", durationSec: 30 }), {
    duration: 30,
    unit: "s",
  });
});

test("client order id is stable for the same run window and direction", () => {
  const run = {
    id: "run_1",
    next_trade_at: 123456,
  } as Parameters<typeof liveClientOrderId>[0];
  const signal = { direction: "Up", quality: 70, reason: "", durationSec: 30 } as const;
  assert.equal(liveClientOrderId(run, signal), liveClientOrderId(run, signal));
  assert.notEqual(liveClientOrderId(run, signal), liveClientOrderId(run, { ...signal, direction: "Down" }));
});
