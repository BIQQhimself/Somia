import assert from "node:assert/strict";
import test from "node:test";
import { assertAccountEnabled, assertGlobalKillSwitch, DerivSafetyError, validateStake } from "../src/lib/deriv/safety";
import { drawdownGuardLevel } from "../src/lib/engine-v2/risk";

const config = { minStake: 0.35, maxStake: 50, maxStakePct: 0.05 };

test("stake limits respect absolute and balance-percentage caps", () => {
  assert.equal(validateStake({ stake: 0.1, balance: 1000, config }).ok, false);
  assert.equal(validateStake({ stake: 2, balance: 20, config }).ok, false);
  const ok = validateStake({ stake: 0.5, balance: 1000, config });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.stake, 0.5);
});

test("real accounts require explicit opt-in and enabled state", () => {
  assert.throws(
    () => assertAccountEnabled({ enabled: false, accountType: "real", realOptInAt: null }),
    (error: Error & { code?: string }) => error.code === "account_disabled"
  );
  assert.throws(
    () => assertAccountEnabled({ enabled: true, accountType: "real", realOptInAt: null }),
    (error: Error & { code?: string }) => error.code === "real_opt_in_required"
  );
  assert.doesNotThrow(() =>
    assertAccountEnabled({ enabled: true, accountType: "real", realOptInAt: Date.now() })
  );
});

test("global kill switch blocks live orders", () => {
  assert.throws(
    () => assertGlobalKillSwitch(true),
    (error: Error & { code?: string }) => error instanceof DerivSafetyError && error.code === "global_kill_switch"
  );
  assert.doesNotThrow(() => assertGlobalKillSwitch(false));
});


test("drawdown guard cools off once, then resumes at defensive size", () => {
  const thresholds = { soft: 20, hard: 40, pause: 70 };
  assert.equal(drawdownGuardLevel(0, thresholds, 1, false), 0);
  assert.equal(drawdownGuardLevel(20, thresholds, 1, false), 1);
  assert.equal(drawdownGuardLevel(40, thresholds, 1, false), 2);
  assert.equal(drawdownGuardLevel(70, thresholds, 1, false), 3);
  assert.equal(drawdownGuardLevel(70, thresholds, 1, true), 2);
  assert.equal(drawdownGuardLevel(80, thresholds, 2, false), 2);
  assert.equal(drawdownGuardLevel(140, thresholds, 2, false), 3);
});
