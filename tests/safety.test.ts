import assert from "node:assert/strict";
import test from "node:test";
import { assertAccountEnabled, assertGlobalKillSwitch, DerivSafetyError, validateStake } from "../src/lib/deriv/safety";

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
