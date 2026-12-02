import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DB_PATH = process.env.SOMNIA_DB_PATH || path.join(process.cwd(), ".data", "somnia.db");

type GlobalDb = typeof globalThis & { __somniaDb?: DatabaseSync };

function init() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 4000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      experience TEXT,
      goal TEXT,
      risk_comfort TEXT,
      capital REAL NOT NULL DEFAULT 1000,
      onboarded INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      last_streak_day TEXT,
      badges TEXT NOT NULL DEFAULT '[]',
      starting_balance REAL NOT NULL DEFAULT 1000,
      notify_push INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deriv_accounts (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      loginid TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      balance REAL NOT NULL DEFAULT 0,
      is_virtual INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'deriv',
      active_mode TEXT NOT NULL DEFAULT 'practice',
      token_cipher TEXT,
      token_last4 TEXT,
      connected_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bot_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      bot_slug TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      risk_tier TEXT NOT NULL DEFAULT 'Balanced',
      stake REAL NOT NULL,
      pnl REAL NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      trades INTEGER NOT NULL DEFAULT 0,
      peak_pnl REAL NOT NULL DEFAULT 0,
      max_drawdown REAL NOT NULL DEFAULT 0,
      risk_level INTEGER NOT NULL DEFAULT 0,
      equity TEXT NOT NULL DEFAULT '[]',
      started_at INTEGER NOT NULL,
      stopped_at INTEGER,
      last_trade_at INTEGER,
      next_trade_at INTEGER NOT NULL DEFAULT 0,
      guard_paused_until INTEGER NOT NULL DEFAULT 0,
      guard_note TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS trades (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES bot_runs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      symbol TEXT NOT NULL,
      direction TEXT NOT NULL,
      stake REAL NOT NULL,
      entry_price REAL NOT NULL,
      exit_price REAL,
      outcome TEXT,
      pnl REAL NOT NULL DEFAULT 0,
      digit INTEGER,
      entry_reason TEXT,
      exit_reason TEXT,
      signal_quality REAL NOT NULL DEFAULT 0,
      peak_price REAL,
      trough_price REAL,
      partial_pnl REAL NOT NULL DEFAULT 0,
      partial_exit_price REAL,
      partial_at INTEGER,
      partial_reason TEXT,
      remaining_stake REAL,
      broker TEXT NOT NULL DEFAULT 'simulated',
      account_id TEXT,
      contract_id INTEGER,
      client_order_id TEXT,
      broker_status TEXT,
      broker_payload TEXT,
      opened_at INTEGER NOT NULL,
      closes_at INTEGER NOT NULL,
      closed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '{}',
      read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deriv_connections (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      access_token_cipher TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      scopes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'connected',
      last_error TEXT,
      app_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deriv_oauth_states (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      verifier_cipher TEXT NOT NULL,
      redirect_uri TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deriv_trading_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL,
      account_type TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      balance REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      group_name TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 0,
      real_opt_in_at INTEGER,
      last_synced_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(user_id, account_id)
    );

    CREATE TABLE IF NOT EXISTS deriv_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL,
      run_id TEXT,
      contract_id INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      request_json TEXT NOT NULL DEFAULT '{}',
      response_json TEXT NOT NULL DEFAULT '{}',
      error TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_runs_user ON bot_runs(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_trades_run ON trades(run_id, closed_at);
    CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id, closed_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_deriv_accounts_user ON deriv_trading_accounts(user_id, account_type);
    CREATE INDEX IF NOT EXISTS idx_deriv_orders_user ON deriv_orders(user_id, account_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_deriv_orders_contract ON deriv_orders(account_id, contract_id) WHERE contract_id IS NOT NULL;
  `);

  const accountColumns = db
    .prepare("PRAGMA table_info(deriv_accounts)")
    .all() as Array<{ name: string }>;
  if (!accountColumns.some((column) => column.name === "active_mode")) {
    db.exec("ALTER TABLE deriv_accounts ADD COLUMN active_mode TEXT NOT NULL DEFAULT 'practice'");
    db.exec(
      "UPDATE deriv_accounts SET active_mode = 'real' WHERE mode = 'deriv' AND is_virtual = 0"
    );
  }

  const profileColumns = db.prepare("PRAGMA table_info(profiles)").all() as Array<{ name: string }>;
  if (!profileColumns.some((column) => column.name === "active_deriv_account_id")) {
    db.exec("ALTER TABLE profiles ADD COLUMN active_deriv_account_id TEXT");
  }

  const runColumns = db.prepare("PRAGMA table_info(bot_runs)").all() as Array<{ name: string }>;
  if (!runColumns.some((column) => column.name === "guard_note")) {
    db.exec("ALTER TABLE bot_runs ADD COLUMN guard_note TEXT NOT NULL DEFAULT ''");
  }
  if (!runColumns.some((column) => column.name === "execution_mode")) {
    db.exec("ALTER TABLE bot_runs ADD COLUMN execution_mode TEXT NOT NULL DEFAULT 'simulated'");
  }
  if (!runColumns.some((column) => column.name === "deriv_account_id")) {
    db.exec("ALTER TABLE bot_runs ADD COLUMN deriv_account_id TEXT");
  }

  const tradeColumns = db.prepare("PRAGMA table_info(trades)").all() as Array<{ name: string }>;
  const tradeMigrations: Record<string, string> = {
    entry_reason: "ALTER TABLE trades ADD COLUMN entry_reason TEXT",
    exit_reason: "ALTER TABLE trades ADD COLUMN exit_reason TEXT",
    signal_quality: "ALTER TABLE trades ADD COLUMN signal_quality REAL NOT NULL DEFAULT 0",
    peak_price: "ALTER TABLE trades ADD COLUMN peak_price REAL",
    trough_price: "ALTER TABLE trades ADD COLUMN trough_price REAL",
    partial_pnl: "ALTER TABLE trades ADD COLUMN partial_pnl REAL NOT NULL DEFAULT 0",
    partial_exit_price: "ALTER TABLE trades ADD COLUMN partial_exit_price REAL",
    partial_at: "ALTER TABLE trades ADD COLUMN partial_at INTEGER",
    partial_reason: "ALTER TABLE trades ADD COLUMN partial_reason TEXT",
    remaining_stake: "ALTER TABLE trades ADD COLUMN remaining_stake REAL",
    broker: "ALTER TABLE trades ADD COLUMN broker TEXT NOT NULL DEFAULT 'simulated'",
    account_id: "ALTER TABLE trades ADD COLUMN account_id TEXT",
    contract_id: "ALTER TABLE trades ADD COLUMN contract_id INTEGER",
    client_order_id: "ALTER TABLE trades ADD COLUMN client_order_id TEXT",
    broker_status: "ALTER TABLE trades ADD COLUMN broker_status TEXT",
    broker_payload: "ALTER TABLE trades ADD COLUMN broker_payload TEXT",
  };
  for (const [name, sql] of Object.entries(tradeMigrations)) {
    if (!tradeColumns.some((column) => column.name === name)) db.exec(sql);
  }
  db.exec("UPDATE trades SET remaining_stake = stake WHERE remaining_stake IS NULL");
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_trades_client_order ON trades(client_order_id) WHERE client_order_id IS NOT NULL"
  );

  return db;
}

export function getDb(): DatabaseSync {
  const globalRef = globalThis as GlobalDb;
  if (!globalRef.__somniaDb) globalRef.__somniaDb = init();
  return globalRef.__somniaDb;
}

export function newId(prefix = "") {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "")}`;
}

export type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  created_at: number;
};

export type ProfileRow = {
  user_id: string;
  experience: string | null;
  goal: string | null;
  risk_comfort: string | null;
  capital: number;
  onboarded: number;
  streak: number;
  longest_streak: number;
  last_streak_day: string | null;
  badges: string;
  starting_balance: number;
  notify_push: number;
  active_deriv_account_id: string | null;
  created_at: number;
};

export type AccountRow = {
  user_id: string;
  loginid: string;
  currency: string;
  balance: number;
  is_virtual: number;
  mode: "deriv" | "demo";
  active_mode: "practice" | "real";
  token_cipher: string | null;
  token_last4: string | null;
  connected_at: number;
};

export type RunRow = {
  id: string;
  user_id: string;
  bot_slug: string;
  status: "running" | "stopped";
  risk_tier: string;
  stake: number;
  pnl: number;
  wins: number;
  losses: number;
  trades: number;
  peak_pnl: number;
  max_drawdown: number;
  risk_level: number;
  equity: string;
  started_at: number;
  stopped_at: number | null;
  last_trade_at: number | null;
  next_trade_at: number;
  guard_paused_until: number;
  guard_note: string;
  execution_mode: "simulated" | "deriv";
  deriv_account_id: string | null;
};

export type TradeRow = {
  id: string;
  run_id: string;
  user_id: string;
  symbol: string;
  direction: string;
  stake: number;
  entry_price: number;
  exit_price: number | null;
  outcome: "win" | "loss" | null;
  pnl: number;
  digit: number | null;
  entry_reason: string | null;
  exit_reason: string | null;
  signal_quality: number;
  peak_price: number | null;
  trough_price: number | null;
  partial_pnl: number;
  partial_exit_price: number | null;
  partial_at: number | null;
  partial_reason: string | null;
  remaining_stake: number | null;
  broker: "simulated" | "deriv";
  account_id: string | null;
  contract_id: number | null;
  client_order_id: string | null;
  broker_status: string | null;
  broker_payload: string | null;
  opened_at: number;
  closes_at: number;
  closed_at: number | null;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  meta: string;
  read: number;
  created_at: number;
};

export type DerivConnectionRow = {
  user_id: string;
  access_token_cipher: string;
  expires_at: number;
  scopes: string;
  status: "connected" | "reconnect_required" | "revoked" | "error";
  last_error: string | null;
  app_id: string | null;
  created_at: number;
  updated_at: number;
};

export type DerivOAuthStateRow = {
  id: string;
  user_id: string;
  verifier_cipher: string;
  redirect_uri: string;
  expires_at: number;
  created_at: number;
};

export type DerivTradingAccountRow = {
  id: string;
  user_id: string;
  account_id: string;
  account_type: "demo" | "real";
  currency: string;
  balance: number;
  status: string;
  group_name: string;
  enabled: number;
  real_opt_in_at: number | null;
  last_synced_at: number | null;
  created_at: number;
  updated_at: number;
};

export type DerivOrderRow = {
  id: string;
  user_id: string;
  account_id: string;
  run_id: string | null;
  contract_id: number | null;
  status: "pending" | "open" | "closed" | "failed" | "unknown" | "orphan";
  request_json: string;
  response_json: string;
  error: string | null;
  created_at: number;
  updated_at: number;
};

// ---------------- Users & sessions ----------------

export function findUserByEmail(email: string) {
  return getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.toLowerCase()) as UserRow | undefined;
}

export function findUserById(id: string) {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

export function createUser(input: {
  email: string;
  name: string;
  passwordHash: string | null;
  capital?: number;
}) {
  const db = getDb();
  const id = newId("u_");
  const now = Date.now();
  const capital = input.capital ?? 1000;
  db.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    input.email.toLowerCase(),
    input.name,
    input.passwordHash,
    now
  );
  db.prepare(
    "INSERT INTO profiles (user_id, capital, starting_balance, created_at) VALUES (?, ?, ?, ?)"
  ).run(id, capital, capital, now);
  return id;
}

export function createSession(userId: string, ttlMs = 1000 * 60 * 60 * 24 * 30) {
  const db = getDb();
  const raw = crypto.randomBytes(32).toString("hex");
  const id = crypto.createHash("sha256").update(raw).digest("hex");
  const now = Date.now();
  db.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
    id,
    userId,
    now,
    now + ttlMs
  );
  return raw;
}

export function getSessionUser(rawToken: string) {
  const id = crypto.createHash("sha256").update(rawToken).digest("hex");
  const row = getDb()
    .prepare("SELECT user_id, expires_at FROM sessions WHERE id = ?")
    .get(id) as { user_id: string; expires_at: number } | undefined;
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
    return null;
  }
  return findUserById(row.user_id) ?? null;
}

export function deleteSession(rawToken: string) {
  const id = crypto.createHash("sha256").update(rawToken).digest("hex");
  getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
}

// ---------------- Profile ----------------

export function getProfile(userId: string) {
  return getDb().prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId) as
    | ProfileRow
    | undefined;
}

export function updateProfile(userId: string, patch: Partial<ProfileRow>) {
  const allowed: (keyof ProfileRow)[] = [
    "experience",
    "goal",
    "risk_comfort",
    "capital",
    "onboarded",
    "streak",
    "longest_streak",
    "last_streak_day",
    "badges",
    "starting_balance",
    "notify_push",
    "active_deriv_account_id",
  ];
  const keys = Object.keys(patch).filter((key) => allowed.includes(key as keyof ProfileRow));
  if (!keys.length) return;
  const sets = keys.map((key) => `${key} = ?`).join(", ");
  const values = keys.map((key) => patch[key as keyof ProfileRow] as string | number);
  getDb()
    .prepare(`UPDATE profiles SET ${sets} WHERE user_id = ?`)
    .run(...values, userId);
}

// ---------------- Deriv account ----------------

export function getAccount(userId: string) {
  return getDb()
    .prepare("SELECT * FROM deriv_accounts WHERE user_id = ?")
    .get(userId) as AccountRow | undefined;
}

export function saveAccount(
  userId: string,
  input: {
    loginid: string;
    currency: string;
    balance: number;
    isVirtual: boolean;
    mode: "deriv" | "demo";
    activeMode: "practice" | "real";
    tokenCipher: string | null;
    tokenLast4: string | null;
  }
) {
  getDb()
    .prepare(
      `INSERT INTO deriv_accounts
        (user_id, loginid, currency, balance, is_virtual, mode, active_mode, token_cipher, token_last4, connected_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
        loginid = excluded.loginid, currency = excluded.currency, balance = excluded.balance,
        is_virtual = excluded.is_virtual, mode = excluded.mode, active_mode = excluded.active_mode,
        token_cipher = excluded.token_cipher, token_last4 = excluded.token_last4,
        connected_at = excluded.connected_at`
    )
    .run(
      userId,
      input.loginid,
      input.currency,
      input.balance,
      input.isVirtual ? 1 : 0,
      input.mode,
      input.activeMode,
      input.tokenCipher,
      input.tokenLast4,
      Date.now()
    );
}

export function setActiveMode(userId: string, mode: "practice" | "real") {
  getDb()
    .prepare("UPDATE deriv_accounts SET active_mode = ? WHERE user_id = ?")
    .run(mode, userId);
}

export function removeAccount(userId: string) {
  getDb().prepare("DELETE FROM deriv_accounts WHERE user_id = ?").run(userId);
}

// ---------------- Runs ----------------

export function listRuns(userId: string) {
  return getDb()
    .prepare("SELECT * FROM bot_runs WHERE user_id = ? ORDER BY started_at DESC")
    .all(userId) as RunRow[];
}

export function listActiveRuns() {
  return getDb()
    .prepare("SELECT * FROM bot_runs WHERE status = 'running' ORDER BY started_at ASC")
    .all() as RunRow[];
}

export function listActiveRunsForUser(userId: string) {
  return getDb()
    .prepare("SELECT * FROM bot_runs WHERE user_id = ? AND status = 'running'")
    .all(userId) as RunRow[];
}

export function getRun(id: string, userId?: string) {
  if (userId) {
    return getDb()
      .prepare("SELECT * FROM bot_runs WHERE id = ? AND user_id = ?")
      .get(id, userId) as RunRow | undefined;
  }
  return getDb().prepare("SELECT * FROM bot_runs WHERE id = ?").get(id) as RunRow | undefined;
}

export function getRunByBot(userId: string, botSlug: string) {
  return getDb()
    .prepare("SELECT * FROM bot_runs WHERE user_id = ? AND bot_slug = ? AND status = 'running'")
    .get(userId, botSlug) as RunRow | undefined;
}

export function createRun(input: {
  userId: string;
  botSlug: string;
  riskTier: string;
  stake: number;
  startPnl?: number;
  equity?: { t: number; v: number }[];
  wins?: number;
  losses?: number;
  trades?: number;
  startedAt?: number;
  peakPnl?: number;
  maxDrawdown?: number;
  executionMode?: "simulated" | "deriv";
  derivAccountId?: string | null;
}) {
  const id = newId("run_");
  const now = input.startedAt ?? Date.now();
  getDb()
    .prepare(
      `INSERT INTO bot_runs
        (id, user_id, bot_slug, status, risk_tier, stake, pnl, wins, losses, trades, peak_pnl,
         max_drawdown, equity, started_at, last_trade_at, next_trade_at, execution_mode, deriv_account_id)
       VALUES (?, ?, ?, 'running', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.userId,
      input.botSlug,
      input.riskTier,
      input.stake,
      input.startPnl ?? 0,
      input.wins ?? 0,
      input.losses ?? 0,
      input.trades ?? 0,
      input.peakPnl ?? Math.max(0, input.startPnl ?? 0),
      input.maxDrawdown ?? 0,
      JSON.stringify(input.equity ?? []),
      now,
      now,
      now + 4000,
      input.executionMode ?? "simulated",
      input.derivAccountId ?? null
    );
  return getRun(id)!;
}

export function updateRun(id: string, patch: Partial<RunRow>) {
  const allowed: (keyof RunRow)[] = [
    "status",
    "risk_tier",
    "stake",
    "pnl",
    "wins",
    "losses",
    "trades",
    "peak_pnl",
    "max_drawdown",
    "risk_level",
    "equity",
    "stopped_at",
    "last_trade_at",
    "next_trade_at",
    "guard_paused_until",
    "guard_note",
    "execution_mode",
    "deriv_account_id",
  ];
  const keys = Object.keys(patch).filter((key) => allowed.includes(key as keyof RunRow));
  if (!keys.length) return;
  const sets = keys.map((key) => `${key} = ?`).join(", ");
  const values = keys.map((key) => patch[key as keyof RunRow] as string | number | null);
  getDb()
    .prepare(`UPDATE bot_runs SET ${sets} WHERE id = ?`)
    .run(...values, id);
}

export function stopRun(id: string) {
  getDb()
    .prepare("UPDATE bot_runs SET status = 'stopped', stopped_at = ? WHERE id = ?")
    .run(Date.now(), id);
}

// ---------------- Trades ----------------

export function openTrade(input: {
  runId: string;
  userId: string;
  symbol: string;
  direction: string;
  stake: number;
  entryPrice: number;
  closesAt: number;
  entryReason?: string;
  signalQuality?: number;
  broker?: "simulated" | "deriv";
  accountId?: string | null;
  contractId?: number | null;
  clientOrderId?: string | null;
  brokerStatus?: string | null;
  brokerPayload?: string | null;
}) {
  const id = newId("tr_");
  getDb()
    .prepare(
      `INSERT INTO trades
        (id, run_id, user_id, symbol, direction, stake, entry_price, entry_reason,
         signal_quality, peak_price, trough_price, remaining_stake, opened_at, closes_at,
         broker, account_id, contract_id, client_order_id, broker_status, broker_payload)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.runId,
      input.userId,
      input.symbol,
      input.direction,
      input.stake,
      input.entryPrice,
      input.entryReason ?? null,
      input.signalQuality ?? 0,
      input.entryPrice,
      input.entryPrice,
      input.stake,
      Date.now(),
      input.closesAt,
      input.broker ?? "simulated",
      input.accountId ?? null,
      input.contractId ?? null,
      input.clientOrderId ?? null,
      input.brokerStatus ?? null,
      input.brokerPayload ?? null
    );
  return id;
}

export function updateTrade(id: string, patch: Partial<TradeRow>) {
  const allowed: (keyof TradeRow)[] = [
    "exit_price",
    "outcome",
    "pnl",
    "digit",
    "entry_reason",
    "exit_reason",
    "signal_quality",
    "peak_price",
    "trough_price",
    "partial_pnl",
    "partial_exit_price",
    "partial_at",
    "partial_reason",
    "remaining_stake",
    "closed_at",
    "broker",
    "account_id",
    "contract_id",
    "client_order_id",
    "broker_status",
    "broker_payload",
  ];
  const keys = Object.keys(patch).filter((key) => allowed.includes(key as keyof TradeRow));
  if (!keys.length) return;
  const sets = keys.map((key) => `${key} = ?`).join(", ");
  const values = keys.map((key) => patch[key as keyof TradeRow] as string | number | null);
  getDb()
    .prepare(`UPDATE trades SET ${sets} WHERE id = ?`)
    .run(...values, id);
}

export function closeTrade(
  id: string,
  input: {
    exitPrice: number;
    outcome: "win" | "loss";
    pnl: number;
    digit: number;
    exitReason?: string;
    remainingStake?: number;
  }
) {
  updateTrade(id, {
    exit_price: input.exitPrice,
    outcome: input.outcome,
    pnl: input.pnl,
    digit: input.digit,
    exit_reason: input.exitReason ?? null,
    remaining_stake: input.remainingStake ?? 0,
    closed_at: Date.now(),
  });
}

export function listOpenTradesForRun(runId: string) {
  return getDb()
    .prepare("SELECT * FROM trades WHERE run_id = ? AND closed_at IS NULL ORDER BY closes_at ASC")
    .all(runId) as TradeRow[];
}

export function getTradeByClientOrderId(clientOrderId: string) {
  return getDb()
    .prepare("SELECT * FROM trades WHERE client_order_id = ?")
    .get(clientOrderId) as TradeRow | undefined;
}

export function getTradeByContractId(accountId: string, contractId: number) {
  return getDb()
    .prepare("SELECT * FROM trades WHERE account_id = ? AND contract_id = ?")
    .get(accountId, contractId) as TradeRow | undefined;
}

export function listOpenDerivTrades() {
  return getDb()
    .prepare(
      "SELECT * FROM trades WHERE closed_at IS NULL AND broker = 'deriv' AND contract_id IS NOT NULL ORDER BY opened_at ASC"
    )
    .all() as TradeRow[];
}

export function listOpenTradesForAccount(userId: string, accountId: string) {
  return getDb()
    .prepare(
      "SELECT * FROM trades WHERE user_id = ? AND account_id = ? AND closed_at IS NULL ORDER BY opened_at ASC"
    )
    .all(userId, accountId) as TradeRow[];
}

export function listTradesForRun(runId: string, limit = 50) {
  return getDb()
    .prepare("SELECT * FROM trades WHERE run_id = ? ORDER BY opened_at DESC LIMIT ?")
    .all(runId, limit) as TradeRow[];
}

export function listRecentTrades(userId: string, limit = 40) {
  return getDb()
    .prepare("SELECT * FROM trades WHERE user_id = ? AND closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT ?")
    .all(userId, limit) as TradeRow[];
}

export function countTradesSince(userId: string, since: number) {
  const row = getDb()
    .prepare(
      "SELECT COUNT(*) as n, COALESCE(SUM(pnl), 0) as pnl, SUM(CASE WHEN outcome = 'win' THEN 1 ELSE 0 END) as wins FROM trades WHERE user_id = ? AND closed_at >= ?"
    )
    .get(userId, since) as { n: number; pnl: number; wins: number | null };
  return { trades: row.n, pnl: row.pnl ?? 0, wins: row.wins ?? 0 };
}

// ---------------- Notifications ----------------

export function addNotification(input: {
  userId: string;
  kind: string;
  title: string;
  body: string;
  meta?: Record<string, unknown>;
}) {
  const id = newId("ntf_");
  getDb()
    .prepare(
      "INSERT INTO notifications (id, user_id, kind, title, body, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .run(
      id,
      input.userId,
      input.kind,
      input.title,
      input.body,
      JSON.stringify(input.meta ?? {}),
      Date.now()
    );
  return id;
}

export function listNotifications(userId: string, limit = 30) {
  return getDb()
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
    .all(userId, limit) as NotificationRow[];
}

export function unreadNotificationCount(userId: string) {
  const row = getDb()
    .prepare("SELECT COUNT(*) as n FROM notifications WHERE user_id = ? AND read = 0")
    .get(userId) as { n: number };
  return row.n;
}

export function markAllNotificationsRead(userId: string) {
  getDb().prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(userId);
}

// ---------------- Push ----------------

export function savePushSubscription(input: {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}) {
  getDb()
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`
    )
    .run(newId("ps_"), input.userId, input.endpoint, input.p256dh, input.auth, Date.now());
}

export function listPushSubscriptions(userId: string) {
  return getDb()
    .prepare("SELECT * FROM push_subscriptions WHERE user_id = ?")
    .all(userId) as { id: string; endpoint: string; p256dh: string; auth: string }[];
}

export function removePushSubscription(endpoint: string) {
  getDb().prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
}

// ---------------- Meta ----------------

export function getMeta(key: string) {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setMeta(key: string, value: string) {
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .run(key, value);
}
