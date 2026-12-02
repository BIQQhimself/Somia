import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("Deriv persistence is per-user, single-use and idempotent", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "somnia-deriv-"));
  process.env.SOMNIA_DB_PATH = path.join(dir, "test.db");
  process.env.TOKEN_ENCRYPTION_KEY = "test-key";
  const db = await import("../src/lib/db");
  const store = await import("../src/lib/deriv/store");

  const userA = db.createUser({ email: "a@test.dev", name: "A", passwordHash: null });
  const userB = db.createUser({ email: "b@test.dev", name: "B", passwordHash: null });

  store.createDerivOAuthState({
    state: "state-a",
    userId: userA,
    verifierCipher: "cipher",
    redirectUri: "https://somnia.test/callback",
  });
  const state = store.consumeDerivOAuthState("state-a");
  assert.equal(state?.user_id, userA);
  assert.equal(store.consumeDerivOAuthState("state-a"), null, "state must be single-use");

  const demo = store.upsertDerivTradingAccount({
    userId: userA,
    accountId: "VRTC1",
    accountType: "demo",
    currency: "USD",
    balance: 1000,
    status: "active",
    group: "row",
  });
  assert.equal(demo.enabled, 1, "demo accounts are enabled by default");

  const real = store.upsertDerivTradingAccount({
    userId: userA,
    accountId: "CR1",
    accountType: "real",
    currency: "USD",
    balance: 250,
    status: "active",
    group: "row",
  });
  assert.equal(real.enabled, 0, "real accounts stay off until explicit opt-in");

  store.setDerivTradingAccountEnabled(userA, "CR1", true);
  assert.equal(store.getDerivTradingAccount(userA, "CR1")?.enabled, 1);
  assert.equal(store.listDerivTradingAccounts(userB).length, 0, "accounts are scoped to a user");

  store.setActiveDerivAccount(userA, "CR1");
  assert.equal(store.getActiveDerivAccount(userA)?.account_id, "CR1");
  store.setDerivTradingAccountEnabled(userA, "CR1", false);
  assert.equal(
    store.getActiveDerivAccount(userA)?.account_id,
    "VRTC1",
    "a disabled account must never stay active when another account is enabled"
  );

  const order = store.createDerivOrder({
    id: "run:1:Up",
    userId: userA,
    accountId: "VRTC1",
    runId: "run_1",
    request: { amount: 1, contract_type: "CALL" },
  });
  assert.equal(order.status, "pending");
  const duplicate = store.createDerivOrder({
    id: "run:1:Up",
    userId: userA,
    accountId: "VRTC1",
    runId: "run_1",
    request: { amount: 1, contract_type: "CALL" },
  });
  assert.equal(duplicate.id, order.id, "duplicate client order ids must not create a second order");

  store.updateDerivOrder(order.id, { contract_id: 987, status: "open" });
  assert.equal(store.getDerivOrder(userA, order.id)?.contract_id, 987);
  assert.equal(store.listPendingDerivOrders(userA, "VRTC1").length, 1);

  store.deleteDerivConnection(userA);
  assert.equal(store.listDerivTradingAccounts(userA).length, 0);
  assert.equal(store.getDerivConnection(userA), undefined);
  assert.equal(store.getDerivOrder(userA, order.id)?.contract_id, 987, "orders remain as an audit trail");

  fs.rmSync(dir, { recursive: true, force: true });
});
