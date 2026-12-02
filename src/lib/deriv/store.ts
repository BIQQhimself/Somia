import {
  getDb,
  newId,
  type DerivConnectionRow,
  type DerivOAuthStateRow,
  type DerivOrderRow,
  type DerivTradingAccountRow,
} from "@/lib/db";

export function saveDerivConnection(input: {
  userId: string;
  tokenCipher: string;
  expiresAt: number;
  scopes: string;
  appId: string;
  authMethod?: "oauth" | "pat";
}) {
  const now = Date.now();
  getDb()
    .prepare(
      `INSERT INTO deriv_connections
        (user_id, access_token_cipher, expires_at, scopes, status, last_error, app_id, auth_method, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'connected', NULL, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
        access_token_cipher = excluded.access_token_cipher,
        expires_at = excluded.expires_at,
        scopes = excluded.scopes,
        status = 'connected',
        last_error = NULL,
        app_id = excluded.app_id,
        auth_method = excluded.auth_method,
        updated_at = excluded.updated_at`
    )
    .run(
      input.userId,
      input.tokenCipher,
      input.expiresAt,
      input.scopes,
      input.appId,
      input.authMethod ?? "oauth",
      now,
      now
    );
}

export function getDerivConnection(userId: string) {
  return getDb()
    .prepare("SELECT * FROM deriv_connections WHERE user_id = ?")
    .get(userId) as DerivConnectionRow | undefined;
}

export function markDerivConnectionStatus(
  userId: string,
  status: DerivConnectionRow["status"],
  lastError: string | null = null
) {
  getDb()
    .prepare("UPDATE deriv_connections SET status = ?, last_error = ?, updated_at = ? WHERE user_id = ?")
    .run(status, lastError, Date.now(), userId);
}

export function deleteDerivConnection(userId: string) {
  const db = getDb();
  db.prepare("DELETE FROM deriv_oauth_states WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM deriv_trading_accounts WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM deriv_connections WHERE user_id = ?").run(userId);
  db.prepare("UPDATE profiles SET active_deriv_account_id = NULL WHERE user_id = ?").run(userId);
}

export function createDerivOAuthState(input: {
  state: string;
  userId: string;
  verifierCipher: string;
  redirectUri: string;
  ttlMs?: number;
}) {
  const now = Date.now();
  getDb()
    .prepare(
      `INSERT INTO deriv_oauth_states (id, user_id, verifier_cipher, redirect_uri, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.state,
      input.userId,
      input.verifierCipher,
      input.redirectUri,
      now + (input.ttlMs ?? 10 * 60_000),
      now
    );
  return input.state;
}

export function consumeDerivOAuthState(state: string) {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM deriv_oauth_states WHERE id = ?")
    .get(state) as DerivOAuthStateRow | undefined;
  if (!row) return null;
  db.prepare("DELETE FROM deriv_oauth_states WHERE id = ?").run(state);
  if (row.expires_at < Date.now()) return null;
  return row;
}

export function upsertDerivTradingAccount(input: {
  userId: string;
  accountId: string;
  accountType: "demo" | "real";
  currency: string;
  balance: number;
  status: string;
  group: string;
}) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM deriv_trading_accounts WHERE user_id = ? AND account_id = ?")
    .get(input.userId, input.accountId) as DerivTradingAccountRow | undefined;
  const now = Date.now();
  const enabled = existing ? existing.enabled : input.accountType === "demo" ? 1 : 0;
  db.prepare(
    `INSERT INTO deriv_trading_accounts
      (id, user_id, account_id, account_type, currency, balance, status, group_name, enabled,
       real_opt_in_at, last_synced_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, account_id) DO UPDATE SET
      account_type = excluded.account_type,
      currency = excluded.currency,
      balance = excluded.balance,
      status = excluded.status,
      group_name = excluded.group_name,
      last_synced_at = excluded.last_synced_at,
      updated_at = excluded.updated_at`
  ).run(
    existing?.id ?? newId("dta_"),
    input.userId,
    input.accountId,
    input.accountType,
    input.currency,
    input.balance,
    input.status,
    input.group,
    enabled,
    existing?.real_opt_in_at ?? null,
    now,
    existing?.created_at ?? now,
    now
  );
  return getDerivTradingAccount(input.userId, input.accountId)!;
}

export function listDerivTradingAccounts(userId: string) {
  return getDb()
    .prepare(
      "SELECT * FROM deriv_trading_accounts WHERE user_id = ? ORDER BY account_type DESC, created_at ASC"
    )
    .all(userId) as DerivTradingAccountRow[];
}

export function getDerivTradingAccount(userId: string, accountId: string) {
  return getDb()
    .prepare("SELECT * FROM deriv_trading_accounts WHERE user_id = ? AND account_id = ?")
    .get(userId, accountId) as DerivTradingAccountRow | undefined;
}

export function updateDerivAccountBalance(userId: string, accountId: string, balance: number) {
  getDb()
    .prepare(
      "UPDATE deriv_trading_accounts SET balance = ?, last_synced_at = ?, updated_at = ? WHERE user_id = ? AND account_id = ?"
    )
    .run(balance, Date.now(), Date.now(), userId, accountId);
}

export function setDerivTradingAccountEnabled(userId: string, accountId: string, enabled: boolean) {
  const now = Date.now();
  getDb()
    .prepare(
      "UPDATE deriv_trading_accounts SET enabled = ?, real_opt_in_at = ?, updated_at = ? WHERE user_id = ? AND account_id = ?"
    )
    .run(enabled ? 1 : 0, enabled ? now : null, now, userId, accountId);
}

export function setDerivTradingAccountStatus(userId: string, accountId: string, status: string) {
  getDb()
    .prepare("UPDATE deriv_trading_accounts SET status = ?, updated_at = ? WHERE user_id = ? AND account_id = ?")
    .run(status, Date.now(), userId, accountId);
}

export function setActiveDerivAccount(userId: string, accountId: string | null) {
  getDb()
    .prepare("UPDATE profiles SET active_deriv_account_id = ? WHERE user_id = ?")
    .run(accountId, userId);
}

export function getActiveDerivAccount(userId: string) {
  const profile = getDb()
    .prepare("SELECT active_deriv_account_id FROM profiles WHERE user_id = ?")
    .get(userId) as { active_deriv_account_id: string | null } | undefined;
  if (profile?.active_deriv_account_id) {
    const active = getDerivTradingAccount(userId, profile.active_deriv_account_id);
    if (active?.enabled) return active;
  }
  return listDerivTradingAccounts(userId).find((account) => account.enabled) ?? null;
}

export function createDerivOrder(input: {
  id: string;
  userId: string;
  accountId: string;
  runId: string;
  request: Record<string, unknown>;
}) {
  const now = Date.now();
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO deriv_orders
        (id, user_id, account_id, run_id, contract_id, status, request_json, response_json, error, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, 'pending', ?, '{}', NULL, ?, ?)`
    )
    .run(input.id, input.userId, input.accountId, input.runId, JSON.stringify(input.request), now, now);
  return getDerivOrder(input.userId, input.id)!;
}

export function getDerivOrder(userId: string, id: string) {
  return getDb()
    .prepare("SELECT * FROM deriv_orders WHERE user_id = ? AND id = ?")
    .get(userId, id) as DerivOrderRow | undefined;
}

export function updateDerivOrder(
  id: string,
  patch: Partial<Pick<DerivOrderRow, "contract_id" | "status" | "response_json" | "error">>
) {
  const allowed = ["contract_id", "status", "response_json", "error"] as const;
  const keys = Object.keys(patch).filter((key) =>
    allowed.includes(key as (typeof allowed)[number])
  ) as (typeof allowed)[number][];
  if (!keys.length) return;
  const sets = keys.map((key) => `${key} = ?`).join(", ");
  getDb()
    .prepare(`UPDATE deriv_orders SET ${sets}, updated_at = ? WHERE id = ?`)
    .run(...keys.map((key) => patch[key] as string | number | null), Date.now(), id);
}

export function listPendingDerivOrders(userId: string, accountId: string) {
  return getDb()
    .prepare(
      "SELECT * FROM deriv_orders WHERE user_id = ? AND account_id = ? AND status IN ('pending','open') ORDER BY created_at ASC"
    )
    .all(userId, accountId) as DerivOrderRow[];
}
