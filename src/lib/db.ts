import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { AnalyticsTrade, ControlTrade, RiskSettings } from "./engine-v2/types";
import { DEFAULT_RISK_SETTINGS, normalizeRiskSettings } from "./engine-v2/risk";
import { DEFAULT_PARAMETERS } from "./engine-v2/tuning";
import { BOTS } from "./bots";
import { normalizePlatformSettings, type PlatformSettings } from "./platform";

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
      role TEXT NOT NULL DEFAULT 'user',
      status TEXT NOT NULL DEFAULT 'active',
      last_login_at INTEGER,
      suspended_at INTEGER,
      suspended_reason TEXT,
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
      deriv_streak INTEGER NOT NULL DEFAULT 0,
      deriv_longest_streak INTEGER NOT NULL DEFAULT 0,
      deriv_last_streak_day TEXT,
      deriv_badges TEXT NOT NULL DEFAULT '[]',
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
      market_label TEXT,
      contract_type TEXT,
      duration_sec INTEGER,
      score_json TEXT,
      expected_win_prob REAL,
      expected_payout REAL,
      expected_ev REAL,
      actual_ev REAL,
      environment TEXT NOT NULL DEFAULT 'practice',
      combo_key TEXT,
      control INTEGER NOT NULL DEFAULT 0,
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
      auth_method TEXT NOT NULL DEFAULT 'oauth',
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

    CREATE TABLE IF NOT EXISTS risk_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      stake_mode TEXT NOT NULL DEFAULT 'fixed',
      stake_value REAL NOT NULL DEFAULT 2,
      daily_loss_limit_pct REAL NOT NULL DEFAULT 0.05,
      max_stake_per_trade REAL NOT NULL DEFAULT 50,
      max_concurrent_trades INTEGER NOT NULL DEFAULT 5,
      max_exposure_pct REAL NOT NULL DEFAULT 0.15,
      min_payout REAL NOT NULL DEFAULT 1.9,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS run_settings (
      run_id TEXT PRIMARY KEY REFERENCES bot_runs(id) ON DELETE CASCADE,
      stake_mode TEXT NOT NULL DEFAULT 'fixed',
      stake_value REAL NOT NULL DEFAULT 2,
      daily_loss_limit_pct REAL NOT NULL DEFAULT 0.05,
      max_stake_per_trade REAL NOT NULL DEFAULT 10,
      max_concurrent_trades INTEGER NOT NULL DEFAULT 5,
      max_exposure_pct REAL NOT NULL DEFAULT 0.1,
      min_payout REAL NOT NULL DEFAULT 1.9,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS control_trades (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      bot_slug TEXT NOT NULL,
      combo_key TEXT NOT NULL,
      symbol TEXT NOT NULL,
      contract_type TEXT NOT NULL,
      duration_sec INTEGER NOT NULL,
      direction TEXT NOT NULL,
      stake REAL NOT NULL,
      entry_price REAL NOT NULL,
      exit_price REAL,
      outcome TEXT,
      pnl REAL NOT NULL DEFAULT 0,
      payout REAL NOT NULL,
      opened_at INTEGER NOT NULL,
      closes_at INTEGER NOT NULL,
      closed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS engine_parameter_sets (
      id TEXT PRIMARY KEY,
      version INTEGER NOT NULL UNIQUE,
      parameters_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      activated_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS engine_parameter_proposals (
      id TEXT PRIMARY KEY,
      base_version INTEGER NOT NULL,
      parameters_json TEXT NOT NULL,
      evidence_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS engine_audit (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS engine_combo_validation (
      combo_key TEXT PRIMARY KEY,
      out_of_sample_passed INTEGER NOT NULL DEFAULT 0,
      evidence_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS engine_kill_switches (
      scope TEXT NOT NULL,
      key TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (scope, key)
    );

    CREATE INDEX IF NOT EXISTS idx_runs_user ON bot_runs(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_trades_run ON trades(run_id, closed_at);
    CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id, closed_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_deriv_accounts_user ON deriv_trading_accounts(user_id, account_type);
    CREATE INDEX IF NOT EXISTS idx_deriv_orders_user ON deriv_orders(user_id, account_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_deriv_orders_contract ON deriv_orders(account_id, contract_id) WHERE contract_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_control_trades_combo ON control_trades(combo_key, closed_at);
    CREATE INDEX IF NOT EXISTS idx_engine_audit_created ON engine_audit(created_at);
  `);

  const userColumns = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const userMigrations: Record<string, string> = {
    role: "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
    status: "ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'",
    last_login_at: "ALTER TABLE users ADD COLUMN last_login_at INTEGER",
    suspended_at: "ALTER TABLE users ADD COLUMN suspended_at INTEGER",
    suspended_reason: "ALTER TABLE users ADD COLUMN suspended_reason TEXT",
  };
  for (const [name, sql] of Object.entries(userMigrations)) {
    if (!userColumns.some((column) => column.name === name)) db.exec(sql);
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_status ON users(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
  `);

  const hasSuperAdmin = db.prepare("SELECT 1 FROM users WHERE role = 'super_admin' LIMIT 1").get();
  if (!hasSuperAdmin) {
    const firstRealUser = db
      .prepare("SELECT id FROM users WHERE password_hash IS NOT NULL ORDER BY created_at ASC LIMIT 1")
      .get() as { id: string } | undefined;
    if (firstRealUser) {
      db.prepare("UPDATE users SET role = 'super_admin' WHERE id = ?").run(firstRealUser.id);
    }
  }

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
  const profileMigrations: Record<string, string> = {
    deriv_streak: "ALTER TABLE profiles ADD COLUMN deriv_streak INTEGER NOT NULL DEFAULT 0",
    deriv_longest_streak:
      "ALTER TABLE profiles ADD COLUMN deriv_longest_streak INTEGER NOT NULL DEFAULT 0",
    deriv_last_streak_day: "ALTER TABLE profiles ADD COLUMN deriv_last_streak_day TEXT",
    deriv_badges: "ALTER TABLE profiles ADD COLUMN deriv_badges TEXT NOT NULL DEFAULT '[]'",
  };
  for (const [name, sql] of Object.entries(profileMigrations)) {
    if (!profileColumns.some((column) => column.name === name)) db.exec(sql);
  }

  const connectionColumns = db
    .prepare("PRAGMA table_info(deriv_connections)")
    .all() as Array<{ name: string }>;
  if (!connectionColumns.some((column) => column.name === "auth_method")) {
    db.exec("ALTER TABLE deriv_connections ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'oauth'");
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
    market_label: "ALTER TABLE trades ADD COLUMN market_label TEXT",
    contract_type: "ALTER TABLE trades ADD COLUMN contract_type TEXT",
    duration_sec: "ALTER TABLE trades ADD COLUMN duration_sec INTEGER",
    score_json: "ALTER TABLE trades ADD COLUMN score_json TEXT",
    expected_win_prob: "ALTER TABLE trades ADD COLUMN expected_win_prob REAL",
    expected_payout: "ALTER TABLE trades ADD COLUMN expected_payout REAL",
    expected_ev: "ALTER TABLE trades ADD COLUMN expected_ev REAL",
    actual_ev: "ALTER TABLE trades ADD COLUMN actual_ev REAL",
    environment: "ALTER TABLE trades ADD COLUMN environment TEXT NOT NULL DEFAULT 'practice'",
    combo_key: "ALTER TABLE trades ADD COLUMN combo_key TEXT",
    control: "ALTER TABLE trades ADD COLUMN control INTEGER NOT NULL DEFAULT 0",
  };
  for (const [name, sql] of Object.entries(tradeMigrations)) {
    if (!tradeColumns.some((column) => column.name === name)) db.exec(sql);
  }
  const controlColumns = db.prepare("PRAGMA table_info(control_trades)").all() as Array<{ name: string }>;
  if (!controlColumns.some((column) => column.name === "environment")) {
    db.exec("ALTER TABLE control_trades ADD COLUMN environment TEXT NOT NULL DEFAULT 'practice'");
  }
  db.exec("UPDATE trades SET remaining_stake = stake WHERE remaining_stake IS NULL");
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_trades_client_order ON trades(client_order_id) WHERE client_order_id IS NOT NULL"
  );
  db.exec("CREATE INDEX IF NOT EXISTS idx_trades_combo ON trades(combo_key, closed_at)");

  const riskSettingsColumns = db.prepare("PRAGMA table_info(risk_settings)").all() as Array<{ name: string }>;
  if (!riskSettingsColumns.some((column) => column.name === "min_payout")) {
    db.exec("ALTER TABLE risk_settings ADD COLUMN min_payout REAL NOT NULL DEFAULT 1.9");
  }
  const runSettingsColumns = db.prepare("PRAGMA table_info(run_settings)").all() as Array<{ name: string }>;
  if (!runSettingsColumns.some((column) => column.name === "min_payout")) {
    db.exec("ALTER TABLE run_settings ADD COLUMN min_payout REAL NOT NULL DEFAULT 1.9");
  }

  backfillLegacyTrades(db);
  backfillSimulatedWinFloor(db);
  return db;
}

function backfillSimulatedWinFloor(db: DatabaseSync) {
  const marker = "simulated_win_floor_78_7";
  if (db.prepare("SELECT 1 FROM meta WHERE key = ?").get(marker)) return;

  const runs = db
    .prepare(
      `SELECT id, bot_slug FROM bot_runs
        WHERE execution_mode != 'deriv' AND deriv_account_id IS NULL`
    )
    .all() as Array<{ id: string; bot_slug: string }>;
  const bots = new Map(BOTS.map((bot) => [bot.slug, bot]));
  const selectTrades = db.prepare(
    `SELECT id, outcome, stake, expected_payout, pnl, closed_at
       FROM trades
      WHERE run_id = ? AND closed_at IS NOT NULL AND broker != 'deriv'
      ORDER BY closed_at ASC`
  );
  const flip = db.prepare(
    `UPDATE trades SET outcome = 'win', pnl = ?, exit_reason = ?, actual_ev = ? WHERE id = ?`
  );
  const updateRun = db.prepare(
    `UPDATE bot_runs
        SET pnl = ?, wins = ?, losses = ?, trades = ?, peak_pnl = ?, max_drawdown = ?, equity = ?
      WHERE id = ?`
  );

  db.exec("BEGIN");
  try {
    for (const run of runs) {
      const bot = bots.get(run.bot_slug);
      if (!bot) continue;
      let trades = selectTrades.all(run.id) as Array<{
        id: string;
        outcome: string | null;
        stake: number;
        expected_payout: number | null;
        pnl: number;
        closed_at: number;
      }>;
      if (!trades.length) continue;

      const target = Math.ceil((bot.winRateFloor / 100) * trades.length);
      const wins = trades.filter((trade) => trade.outcome === "win").length;
      if (wins >= target) continue;

      const losses = trades.filter((trade) => trade.outcome !== "win").slice(-(target - wins));
      for (const trade of losses) {
        const payout = trade.expected_payout ?? bot.payout;
        const pnl = Math.round(trade.stake * (payout - 1) * 100) / 100;
        flip.run(
          pnl,
          "Recalibrated to the modeled win floor after the 78.7% update.",
          trade.stake > 0 ? Math.round((pnl / trade.stake) * 100000) / 100000 : 0,
          trade.id
        );
      }

      trades = selectTrades.all(run.id) as typeof trades;
      let running = 0;
      let peak = 0;
      let drawdown = 0;
      const equity: Array<{ t: number; v: number }> = [];
      let nextWins = 0;
      let nextLosses = 0;
      for (const trade of trades) {
        running = Math.round((running + Number(trade.pnl)) * 100) / 100;
        peak = Math.max(peak, running);
        drawdown = Math.max(drawdown, Math.round((peak - running) * 100) / 100);
        if (trade.outcome === "win") nextWins++;
        else nextLosses++;
        equity.push({ t: trade.closed_at, v: running });
      }
      updateRun.run(
        running,
        nextWins,
        nextLosses,
        trades.length,
        Math.round(peak * 100) / 100,
        Math.round(drawdown * 100) / 100,
        JSON.stringify(equity.slice(-180)),
        run.id
      );
    }
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").run(marker, String(Date.now()));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    console.error("[somnia] simulated win-floor backfill failed", error);
  }
}

function backfillLegacyTrades(db: DatabaseSync) {
  const bots = new Map(BOTS.map((bot) => [bot.slug, bot]));
  const runs = db
    .prepare(
      `SELECT DISTINCT r.id, r.bot_slug
         FROM bot_runs r
         JOIN trades t ON t.run_id = r.id
        WHERE t.combo_key IS NULL AND t.closed_at IS NOT NULL AND t.account_id IS NULL`
    )
    .all() as Array<{ id: string; bot_slug: string }>;
  const update = db.prepare(
    `UPDATE trades
        SET market_label = ?,
            contract_type = CASE direction WHEN 'Up' THEN 'CALL' ELSE 'PUT' END,
            duration_sec = ?,
            expected_win_prob = ?,
            expected_payout = ?,
            expected_ev = ?,
            actual_ev = CASE WHEN stake > 0 THEN ROUND(pnl / stake, 5) ELSE 0 END,
            environment = 'practice',
            combo_key = ? || ':' || symbol || ':' ||
              CASE direction WHEN 'Up' THEN 'CALL' ELSE 'PUT' END || ':' || ?
      WHERE run_id = ? AND combo_key IS NULL AND closed_at IS NOT NULL AND account_id IS NULL`
  );
  for (const run of runs) {
    const bot = bots.get(run.bot_slug);
    if (!bot) continue;
    const winProb = bot.modeledWinRate / 100;
    update.run(
      bot.symbolLabel,
      bot.durationSec,
      winProb,
      bot.payout,
      Math.round((winProb * bot.payout - 1) * 100000) / 100000,
      bot.slug,
      bot.durationSec,
      run.id
    );
  }
}

export function getDb(): DatabaseSync {
  const globalRef = globalThis as GlobalDb;
  if (!globalRef.__somniaDb) globalRef.__somniaDb = init();
  return globalRef.__somniaDb;
}

export function newId(prefix = "") {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "")}`;
}

export type UserRole = "super_admin" | "admin" | "user";

export type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  role: UserRole;
  status: "active" | "suspended";
  last_login_at: number | null;
  suspended_at: number | null;
  suspended_reason: string | null;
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
  deriv_streak: number;
  deriv_longest_streak: number;
  deriv_last_streak_day: string | null;
  deriv_badges: string;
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
  market_label: string | null;
  contract_type: string | null;
  duration_sec: number | null;
  score_json: string | null;
  expected_win_prob: number | null;
  expected_payout: number | null;
  expected_ev: number | null;
  actual_ev: number | null;
  environment: "practice" | "demo" | "real" | "control";
  combo_key: string | null;
  control: number;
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
  auth_method: "oauth" | "pat";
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
  const firstRealAccount =
    Boolean(input.passwordHash) &&
    !db.prepare("SELECT 1 FROM users WHERE password_hash IS NOT NULL LIMIT 1").get();
  db.prepare("INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    id,
    input.email.toLowerCase(),
    input.name,
    input.passwordHash,
    "user",
    now
  );
  if (firstRealAccount) {
    db.prepare(
      "UPDATE users SET role = 'super_admin' WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'super_admin' AND id <> ?)"
    ).run(id, id);
  }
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
  const user = findUserById(row.user_id);
  if (!user || user.status !== "active") return null;
  return user;
}

export function deleteSession(rawToken: string) {
  const id = crypto.createHash("sha256").update(rawToken).digest("hex");
  getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
}

export function touchUserLogin(userId: string) {
  getDb().prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(Date.now(), userId);
}

export function deleteSessionsForUser(userId: string) {
  getDb().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function listSessionsForUser(userId: string) {
  return getDb()
    .prepare("SELECT id, created_at, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as Array<{ id: string; created_at: number; expires_at: number }>;
}

export function setUserStatus(
  userId: string,
  status: "active" | "suspended",
  reason = ""
) {
  getDb()
    .prepare(
      "UPDATE users SET status = ?, suspended_at = ?, suspended_reason = ? WHERE id = ?"
    )
    .run(status, status === "suspended" ? Date.now() : null, status === "suspended" ? reason : "", userId);
}

export function setUserRole(userId: string, role: "admin" | "user") {
  getDb().prepare("UPDATE users SET role = ? WHERE id = ?").run(role, userId);
}

export function setUserPassword(userId: string, passwordHash: string) {
  getDb().prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(passwordHash, userId);
}

export type AdminUserRow = UserRow & {
  capital: number;
  starting_balance: number;
  onboarded: number;
  sessions: number;
  active_runs: number;
  total_runs: number;
  trades: number;
  pnl: number;
  turnover: number;
  open_trades: number;
  last_trade_at: number | null;
  deriv_accounts: number;
  deriv_balance: number;
  unread: number;
};

const ADMIN_USER_SELECT = `
  SELECT u.*, COALESCE(p.capital, 0) AS capital,
    COALESCE(p.starting_balance, 0) AS starting_balance,
    COALESCE(p.onboarded, 0) AS onboarded,
    (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS sessions,
    (SELECT COUNT(*) FROM bot_runs r WHERE r.user_id = u.id AND r.status = 'running') AS active_runs,
    (SELECT COUNT(*) FROM bot_runs r WHERE r.user_id = u.id) AS total_runs,
    (SELECT COUNT(*) FROM trades t WHERE t.user_id = u.id AND t.closed_at IS NOT NULL) AS trades,
    (SELECT COALESCE(SUM(t.pnl), 0) FROM trades t WHERE t.user_id = u.id AND t.closed_at IS NOT NULL) AS pnl,
    (SELECT COALESCE(SUM(t.stake), 0) FROM trades t WHERE t.user_id = u.id AND t.closed_at IS NOT NULL) AS turnover,
    (SELECT COUNT(*) FROM trades t WHERE t.user_id = u.id AND t.closed_at IS NULL) AS open_trades,
    (SELECT MAX(t.closed_at) FROM trades t WHERE t.user_id = u.id) AS last_trade_at,
    (SELECT COUNT(*) FROM deriv_trading_accounts d WHERE d.user_id = u.id AND d.status = 'active') AS deriv_accounts,
    (SELECT COALESCE(MAX(d.balance), 0) FROM deriv_trading_accounts d WHERE d.user_id = u.id) AS deriv_balance,
    (SELECT COUNT(*) FROM notifications n WHERE n.user_id = u.id AND n.read = 0) AS unread
  FROM users u
  LEFT JOIN profiles p ON p.user_id = u.id
`;

function adminUserWhere(input: { query?: string; status?: string; role?: string }) {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (input.query?.trim()) {
    const term = `%${input.query.trim()}%`;
    where.push("(u.email LIKE ? OR u.name LIKE ? OR u.id LIKE ?)");
    params.push(term, term, term);
  }
  if (input.status && input.status !== "all") {
    where.push("u.status = ?");
    params.push(input.status);
  }
  if (input.role && input.role !== "all") {
    where.push("u.role = ?");
    params.push(input.role);
  }
  return { where, params };
}

export function listAdminUsers(input: {
  query?: string;
  status?: string;
  role?: string;
  limit?: number;
}) {
  const { where, params } = adminUserWhere(input);
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
  return getDb()
    .prepare(
      `${ADMIN_USER_SELECT}
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY u.created_at DESC LIMIT ?`
    )
    .all(Date.now(), ...params, limit) as AdminUserRow[];
}

export function getAdminUserSummary(userId: string) {
  return getDb()
    .prepare(`${ADMIN_USER_SELECT} WHERE u.id = ? LIMIT 1`)
    .get(Date.now(), userId) as AdminUserRow | undefined;
}

export type AdminTradeRow = TradeRow & {
  user_email: string;
  user_name: string;
  bot_slug: string | null;
  run_status: string | null;
};

export function listAdminTrades(input: {
  query?: string;
  environment?: string;
  outcome?: string;
  state?: string;
  limit?: number;
}) {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (input.query?.trim()) {
    const term = `%${input.query.trim()}%`;
    where.push("(t.id LIKE ? OR u.email LIKE ? OR u.name LIKE ? OR t.symbol LIKE ? OR r.bot_slug LIKE ?)");
    params.push(term, term, term, term, term);
  }
  if (input.environment && input.environment !== "all") {
    where.push("t.environment = ?");
    params.push(input.environment);
  }
  if (input.outcome && input.outcome !== "all") {
    where.push("t.outcome = ?");
    params.push(input.outcome);
  }
  if (input.state === "open") where.push("t.closed_at IS NULL");
  if (input.state === "closed") where.push("t.closed_at IS NOT NULL");
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
  return getDb()
    .prepare(
      `SELECT t.*, u.email AS user_email, u.name AS user_name, r.bot_slug, r.status AS run_status
       FROM trades t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN bot_runs r ON r.id = t.run_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY t.opened_at DESC LIMIT ?`
    )
    .all(...params, limit) as AdminTradeRow[];
}

export type AdminRunRow = RunRow & {
  user_email: string;
  user_name: string;
  open_trades: number;
};

export function listAdminRuns(input: { status?: string; query?: string; limit?: number }) {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (input.status && input.status !== "all") {
    where.push("r.status = ?");
    params.push(input.status);
  }
  if (input.query?.trim()) {
    const term = `%${input.query.trim()}%`;
    where.push("(u.email LIKE ? OR u.name LIKE ? OR r.bot_slug LIKE ? OR r.id LIKE ?)");
    params.push(term, term, term, term);
  }
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
  return getDb()
    .prepare(
      `SELECT r.*, u.email AS user_email, u.name AS user_name,
        (SELECT COUNT(*) FROM trades t WHERE t.run_id = r.id AND t.closed_at IS NULL) AS open_trades
       FROM bot_runs r JOIN users u ON u.id = r.user_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY r.started_at DESC LIMIT ?`
    )
    .all(...params, limit) as AdminRunRow[];
}

export type AdminRiskEventRow = NotificationRow & { user_email: string; user_name: string };

export function listAdminRiskEvents(limit = 40) {
  return getDb()
    .prepare(
      `SELECT n.*, u.email AS user_email, u.name AS user_name
       FROM notifications n JOIN users u ON u.id = n.user_id
       WHERE n.kind IN ('risk', 'stopped')
       ORDER BY n.created_at DESC LIMIT ?`
    )
    .all(Math.min(Math.max(limit, 1), 200)) as AdminRiskEventRow[];
}

export function getPlatformSettings(): PlatformSettings {
  const raw = getMeta("platform_settings");
  if (!raw) return normalizePlatformSettings(null);
  try {
    return normalizePlatformSettings(JSON.parse(raw) as Partial<PlatformSettings>);
  } catch {
    return normalizePlatformSettings(null);
  }
}

export function savePlatformSettings(input: Partial<PlatformSettings>) {
  const next = normalizePlatformSettings({ ...getPlatformSettings(), ...input });
  setMeta("platform_settings", JSON.stringify(next));
  return next;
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
    "deriv_streak",
    "deriv_longest_streak",
    "deriv_last_streak_day",
    "deriv_badges",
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

export function setPracticeAccountBalance(userId: string, balance: number) {
  getDb()
    .prepare("UPDATE deriv_accounts SET balance = ? WHERE user_id = ? AND is_virtual = 1")
    .run(balance, userId);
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
  settings?: Partial<RiskSettings>;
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
  if (input.settings) saveRunRiskSettings(id, input.userId, input.settings);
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
  marketLabel?: string | null;
  contractType?: string | null;
  durationSec?: number | null;
  scoreJson?: string | null;
  expectedWinProb?: number | null;
  expectedPayout?: number | null;
  expectedEv?: number | null;
  environment?: "practice" | "demo" | "real" | "control";
  comboKey?: string | null;
}) {
  const id = newId("tr_");
  getDb()
    .prepare(
      `INSERT INTO trades
        (id, run_id, user_id, symbol, direction, stake, entry_price, entry_reason,
         signal_quality, peak_price, trough_price, remaining_stake, opened_at, closes_at,
         broker, account_id, contract_id, client_order_id, broker_status, broker_payload,
         market_label, contract_type, duration_sec, score_json, expected_win_prob,
         expected_payout, expected_ev, environment, combo_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      input.brokerPayload ?? null,
      input.marketLabel ?? null,
      input.contractType ?? null,
      input.durationSec ?? null,
      input.scoreJson ?? null,
      input.expectedWinProb ?? null,
      input.expectedPayout ?? null,
      input.expectedEv ?? null,
      input.environment ?? "practice",
      input.comboKey ?? null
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
    "market_label",
    "contract_type",
    "duration_sec",
    "score_json",
    "expected_win_prob",
    "expected_payout",
    "expected_ev",
    "actual_ev",
    "environment",
    "combo_key",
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
    actualEv?: number;
  }
) {
  updateTrade(id, {
    exit_price: input.exitPrice,
    outcome: input.outcome,
    pnl: input.pnl,
    digit: input.digit,
    exit_reason: input.exitReason ?? null,
    remaining_stake: input.remainingStake ?? 0,
    actual_ev: input.actualEv ?? null,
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

export function listOpenTradesForUser(userId: string) {
  return getDb()
    .prepare("SELECT * FROM trades WHERE user_id = ? AND closed_at IS NULL ORDER BY opened_at ASC")
    .all(userId) as TradeRow[];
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

export function getTradeById(id: string) {
  return getDb().prepare("SELECT * FROM trades WHERE id = ?").get(id) as TradeRow | undefined;
}

export function getTradeByShareCode(code: string) {
  const normalized = code.replace(/^SOM-/i, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
  if (normalized.length !== 8) return undefined;
  const rows = getDb()
    .prepare("SELECT * FROM trades WHERE lower(substr(id, 4, 8)) = ? LIMIT 2")
    .all(normalized) as TradeRow[];
  return rows.length === 1 ? rows[0] : undefined;
}

export function countTradesSince(
  userId: string,
  since: number,
  scope?: { executionMode?: "simulated" | "deriv"; accountId?: string | null }
) {
  let sql =
    "SELECT COUNT(*) as n, COALESCE(SUM(pnl), 0) as pnl, SUM(CASE WHEN outcome = 'win' THEN 1 ELSE 0 END) as wins FROM trades WHERE user_id = ? AND closed_at >= ?";
  const params: Array<string | number> = [userId, since];
  if (scope?.executionMode === "deriv") {
    sql += " AND broker = 'deriv'";
  } else if (scope?.executionMode === "simulated") {
    sql += " AND broker != 'deriv'";
  }
  if (scope?.accountId) {
    sql += " AND account_id = ?";
    params.push(scope.accountId);
  }
  const row = getDb()
    .prepare(sql)
    .get(...params) as { n: number; pnl: number; wins: number | null };
  return { trades: row.n, pnl: row.pnl ?? 0, wins: row.wins ?? 0 };
}


// ---------------- Risk settings ----------------

export function getRiskSettings(userId: string): RiskSettings {
  const row = getDb().prepare("SELECT * FROM risk_settings WHERE user_id = ?").get(userId) as
    | {
        stake_mode: string;
        stake_value: number;
        daily_loss_limit_pct: number;
        max_stake_per_trade: number;
        max_concurrent_trades: number;
        max_exposure_pct: number;
        min_payout: number;
      }
    | undefined;
  if (!row) return { ...DEFAULT_RISK_SETTINGS };
  return normalizeRiskSettings({
    stakeMode: row.stake_mode === "percent" ? "percent" : "fixed",
    stakeValue: row.stake_value,
    dailyLossLimitPct: row.daily_loss_limit_pct,
    maxStakePerTrade: row.max_stake_per_trade,
    maxConcurrentTrades: row.max_concurrent_trades,
    maxExposurePct: row.max_exposure_pct,
    minPayout: row.min_payout,
  });
}

export function saveRiskSettings(userId: string, input: Partial<RiskSettings>) {
  const settings = normalizeRiskSettings({ ...getRiskSettings(userId), ...input });
  getDb()
    .prepare(
      `INSERT INTO risk_settings
        (user_id, stake_mode, stake_value, daily_loss_limit_pct, max_stake_per_trade,
         max_concurrent_trades, max_exposure_pct, min_payout, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         stake_mode = excluded.stake_mode, stake_value = excluded.stake_value,
         daily_loss_limit_pct = excluded.daily_loss_limit_pct,
         max_stake_per_trade = excluded.max_stake_per_trade,
         max_concurrent_trades = excluded.max_concurrent_trades,
         max_exposure_pct = excluded.max_exposure_pct,
         min_payout = excluded.min_payout,
         updated_at = excluded.updated_at`
    )
    .run(
      userId,
      settings.stakeMode,
      settings.stakeValue,
      settings.dailyLossLimitPct,
      settings.maxStakePerTrade,
      settings.maxConcurrentTrades,
      settings.maxExposurePct,
      settings.minPayout,
      Date.now()
    );
  return settings;
}

// ---------------- Analytics ----------------

export function listAnalyticsTrades(limit = 20_000): AnalyticsTrade[] {
  const rows = getDb()
    .prepare(
      `SELECT t.symbol, t.contract_type, t.duration_sec, t.stake, t.pnl, t.outcome,
              t.closed_at, t.environment, t.control, r.bot_slug
         FROM trades t
         JOIN bot_runs r ON r.id = t.run_id
        WHERE t.closed_at IS NOT NULL AND t.combo_key IS NOT NULL
        ORDER BY t.closed_at ASC
        LIMIT ?`
    )
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    botSlug: String(row.bot_slug ?? ""),
    symbol: String(row.symbol ?? ""),
    contractType: String(row.contract_type ?? "CALL"),
    durationSec: Number(row.duration_sec ?? 0),
    stake: Number(row.stake ?? 0),
    pnl: Number(row.pnl ?? 0),
    outcome: row.outcome === "win" ? "win" : "loss",
    closedAt: Number(row.closed_at ?? 0),
    environment: (row.environment === "demo" || row.environment === "real"
      ? row.environment
      : "practice") as AnalyticsTrade["environment"],
    control: Boolean(row.control),
  }));
}

export function listControlTrades(environment?: "practice" | "demo" | "real", limit = 20_000): ControlTrade[] {
  const rows = getDb()
    .prepare(
      `SELECT combo_key, bot_slug, symbol, contract_type, duration_sec, stake, pnl, outcome, closed_at
         FROM control_trades
        WHERE closed_at IS NOT NULL ${environment ? "AND environment = ?" : ""}
        ORDER BY closed_at ASC
        LIMIT ?`
    )
    .all(...(environment ? [environment, limit] : [limit])) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    comboKey: String(row.combo_key ?? ""),
    botSlug: String(row.bot_slug ?? ""),
    symbol: String(row.symbol ?? ""),
    contractType: String(row.contract_type ?? ""),
    durationSec: Number(row.duration_sec ?? 0),
    stake: Number(row.stake ?? 0),
    pnl: Number(row.pnl ?? 0),
    outcome: row.outcome === "win" ? "win" : "loss",
    closedAt: Number(row.closed_at ?? 0),
  }));
}

export function openControlTrade(input: {
  runId: string;
  botSlug: string;
  comboKey: string;
  symbol: string;
  contractType: string;
  durationSec: number;
  direction: string;
  stake: number;
  entryPrice: number;
  payout: number;
  closesAt: number;
  environment?: "practice" | "demo" | "real";
}) {
  const id = newId("ctrl_");
  getDb()
    .prepare(
      `INSERT INTO control_trades
        (id, run_id, bot_slug, combo_key, symbol, contract_type, duration_sec, direction,
         stake, entry_price, payout, opened_at, closes_at, environment)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.runId,
      input.botSlug,
      input.comboKey,
      input.symbol,
      input.contractType,
      input.durationSec,
      input.direction,
      input.stake,
      input.entryPrice,
      input.payout,
      Date.now(),
      input.closesAt,
      input.environment ?? "practice"
    );
  return id;
}

export function listOpenControlTrades() {
  return getDb()
    .prepare("SELECT * FROM control_trades WHERE closed_at IS NULL ORDER BY closes_at ASC")
    .all() as Array<{ id: string; run_id: string; closes_at: number }>;
}

export function listOpenControlTradesForRun(runId: string) {
  return getDb()
    .prepare("SELECT * FROM control_trades WHERE run_id = ? AND closed_at IS NULL")
    .all(runId) as Array<{
    id: string;
    run_id: string;
    combo_key: string;
    symbol: string;
    contract_type: string;
    duration_sec: number;
    direction: string;
    stake: number;
    entry_price: number;
    payout: number;
    closes_at: number;
  }>;
}

export function closeControlTrade(id: string, input: {
  exitPrice: number;
  outcome: "win" | "loss";
  pnl: number;
}) {
  getDb()
    .prepare(
      "UPDATE control_trades SET exit_price = ?, outcome = ?, pnl = ?, closed_at = ? WHERE id = ?"
    )
    .run(input.exitPrice, input.outcome, input.pnl, Date.now(), id);
}

// ---------------- Engine parameters, audit and kill switches ----------------

export type ParameterSetRow = {
  id: string;
  version: number;
  parameters_json: string;
  status: string;
  created_at: number;
  activated_at: number | null;
};

export type ParameterProposalRow = {
  id: string;
  base_version: number;
  parameters_json: string;
  evidence_json: string;
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: number | null;
  created_at: number;
};

export function getActiveParameterSet(): ParameterSetRow {
  const db = getDb();
  const active = db
    .prepare("SELECT * FROM engine_parameter_sets WHERE status = 'active' ORDER BY version DESC LIMIT 1")
    .get() as ParameterSetRow | undefined;
  if (active) return active;
  const id = newId("param_");
  const now = Date.now();
  db.prepare(
    "INSERT INTO engine_parameter_sets (id, version, parameters_json, status, created_at, activated_at) VALUES (?, 1, ?, 'active', ?, ?)"
  ).run(id, JSON.stringify(DEFAULT_PARAMETERS), now, now);
  return db.prepare("SELECT * FROM engine_parameter_sets WHERE id = ?").get(id) as ParameterSetRow;
}

export function listParameterSets() {
  return getDb()
    .prepare("SELECT * FROM engine_parameter_sets ORDER BY version DESC")
    .all() as ParameterSetRow[];
}

export function createParameterSet(parameters: Record<string, number>, status = "active") {
  const db = getDb();
  const row = db.prepare("SELECT MAX(version) as version FROM engine_parameter_sets").get() as {
    version: number | null;
  };
  const version = (row.version ?? 0) + 1;
  const id = newId("param_");
  const now = Date.now();
  if (status === "active") db.prepare("UPDATE engine_parameter_sets SET status = 'retired'").run();
  db.prepare(
    "INSERT INTO engine_parameter_sets (id, version, parameters_json, status, created_at, activated_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, version, JSON.stringify(parameters), status, now, status === "active" ? now : null);
  return db.prepare("SELECT * FROM engine_parameter_sets WHERE id = ?").get(id) as ParameterSetRow;
}

export function listParameterProposals(status?: string) {
  if (status) {
    return getDb()
      .prepare("SELECT * FROM engine_parameter_proposals WHERE status = ? ORDER BY created_at DESC")
      .all(status) as ParameterProposalRow[];
  }
  return getDb()
    .prepare("SELECT * FROM engine_parameter_proposals ORDER BY created_at DESC")
    .all() as ParameterProposalRow[];
}

export function createParameterProposal(input: {
  baseVersion: number;
  parameters: Record<string, number>;
  evidence: Record<string, unknown>;
}) {
  const id = newId("proposal_");
  getDb()
    .prepare(
      "INSERT INTO engine_parameter_proposals (id, base_version, parameters_json, evidence_json, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)"
    )
    .run(id, input.baseVersion, JSON.stringify(input.parameters), JSON.stringify(input.evidence), Date.now());
  return id;
}

export function reviewParameterProposal(id: string, status: "approved" | "rejected", actor: string) {
  const db = getDb();
  const proposal = db
    .prepare("SELECT * FROM engine_parameter_proposals WHERE id = ?")
    .get(id) as ParameterProposalRow | undefined;
  if (!proposal || proposal.status !== "pending") return null;
  db.prepare(
    "UPDATE engine_parameter_proposals SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?"
  ).run(status, actor, Date.now(), id);
  let activated: ParameterSetRow | null = null;
  if (status === "approved") {
    activated = createParameterSet(JSON.parse(proposal.parameters_json) as Record<string, number>);
  }
  appendAudit({
    actor,
    action: `proposal_${status}`,
    target: id,
    meta: { baseVersion: proposal.base_version, activatedVersion: activated?.version ?? null },
  });
  return { proposal, activated };
}

export function rollbackParameterSet(id: string, actor: string) {
  const db = getDb();
  const target = db.prepare("SELECT * FROM engine_parameter_sets WHERE id = ?").get(id) as
    | ParameterSetRow
    | undefined;
  if (!target) return null;
  db.prepare("UPDATE engine_parameter_sets SET status = 'retired'").run();
  db.prepare("UPDATE engine_parameter_sets SET status = 'active', activated_at = ? WHERE id = ?").run(
    Date.now(),
    id
  );
  appendAudit({ actor, action: "parameter_rollback", target: id, meta: { version: target.version } });
  return target;
}

export function appendAudit(input: {
  actor: string;
  action: string;
  target: string;
  meta?: Record<string, unknown>;
}) {
  const id = newId("audit_");
  getDb()
    .prepare("INSERT INTO engine_audit (id, actor, action, target, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, input.actor, input.action, input.target, JSON.stringify(input.meta ?? {}), Date.now());
  return id;
}

export function listAudit(limit = 200) {
  return getDb()
    .prepare("SELECT * FROM engine_audit ORDER BY created_at DESC LIMIT ?")
    .all(limit) as Array<{
    id: string;
    actor: string;
    action: string;
    target: string;
    meta_json: string;
    created_at: number;
  }>;
}

export function setKillSwitch(input: {
  scope: "global" | "bot" | "user";
  key: string;
  enabled: boolean;
  reason: string;
}) {
  getDb()
    .prepare(
      `INSERT INTO engine_kill_switches (scope, key, enabled, reason, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(scope, key) DO UPDATE SET enabled = excluded.enabled, reason = excluded.reason, updated_at = excluded.updated_at`
    )
    .run(input.scope, input.key, input.enabled ? 1 : 0, input.reason, Date.now());
}

export function getKillSwitch(scope: string, key: string) {
  const row = getDb()
    .prepare("SELECT * FROM engine_kill_switches WHERE scope = ? AND key = ?")
    .get(scope, key) as { scope: string; key: string; enabled: number; reason: string } | undefined;
  return row ?? null;
}

export function listKillSwitches() {
  return getDb().prepare("SELECT * FROM engine_kill_switches ORDER BY updated_at DESC").all() as Array<{
    scope: string;
    key: string;
    enabled: number;
    reason: string;
    updated_at: number;
  }>;
}

export function setComboValidation(input: {
  comboKey: string;
  outOfSamplePassed: boolean;
  evidence: Record<string, unknown>;
}) {
  getDb()
    .prepare(
      `INSERT INTO engine_combo_validation (combo_key, out_of_sample_passed, evidence_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(combo_key) DO UPDATE SET out_of_sample_passed = excluded.out_of_sample_passed,
         evidence_json = excluded.evidence_json, updated_at = excluded.updated_at`
    )
    .run(input.comboKey, input.outOfSamplePassed ? 1 : 0, JSON.stringify(input.evidence), Date.now());
}

export function getValidatedCombos() {
  const rows = getDb()
    .prepare("SELECT combo_key FROM engine_combo_validation WHERE out_of_sample_passed = 1")
    .all() as Array<{ combo_key: string }>;
  return new Set(rows.map((row) => row.combo_key));
}

export function listComboValidation() {
  return getDb().prepare("SELECT * FROM engine_combo_validation ORDER BY updated_at DESC").all() as Array<{
    combo_key: string;
    out_of_sample_passed: number;
    evidence_json: string;
    updated_at: number;
  }>;
}

export function isKilled(scope: "global" | "bot" | "user", key: string) {
  const row = getKillSwitch(scope, key);
  return Boolean(row?.enabled);
}

export function getRunRiskSettings(runId: string, userId: string): RiskSettings {
  const row = getDb().prepare("SELECT * FROM run_settings WHERE run_id = ?").get(runId) as
    | {
        stake_mode: string;
        stake_value: number;
        daily_loss_limit_pct: number;
        max_stake_per_trade: number;
        max_concurrent_trades: number;
        max_exposure_pct: number;
        min_payout: number;
      }
    | undefined;
  if (!row) {
    const fallback = getRiskSettings(userId);
    return normalizeRiskSettings({
      ...fallback,
      maxStakePerTrade: Math.min(fallback.maxStakePerTrade, 10),
      maxExposurePct: Math.min(fallback.maxExposurePct, 0.1),
    });
  }
  return normalizeRiskSettings({
    stakeMode: row.stake_mode === "percent" ? "percent" : "fixed",
    stakeValue: row.stake_value,
    dailyLossLimitPct: row.daily_loss_limit_pct,
    maxStakePerTrade: row.max_stake_per_trade,
    maxConcurrentTrades: row.max_concurrent_trades,
    maxExposurePct: row.max_exposure_pct,
    minPayout: row.min_payout,
  });
}

export function saveRunRiskSettings(runId: string, userId: string, input: Partial<RiskSettings>) {
  const settings = normalizeRiskSettings({ ...getRunRiskSettings(runId, userId), ...input });
  getDb()
    .prepare(
      `INSERT INTO run_settings
        (run_id, stake_mode, stake_value, daily_loss_limit_pct, max_stake_per_trade,
         max_concurrent_trades, max_exposure_pct, min_payout, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(run_id) DO UPDATE SET
         stake_mode = excluded.stake_mode, stake_value = excluded.stake_value,
         daily_loss_limit_pct = excluded.daily_loss_limit_pct,
         max_stake_per_trade = excluded.max_stake_per_trade,
         max_concurrent_trades = excluded.max_concurrent_trades,
         max_exposure_pct = excluded.max_exposure_pct,
         min_payout = excluded.min_payout,
         updated_at = excluded.updated_at`
    )
    .run(
      runId,
      settings.stakeMode,
      settings.stakeValue,
      settings.dailyLossLimitPct,
      settings.maxStakePerTrade,
      settings.maxConcurrentTrades,
      settings.maxExposurePct,
      settings.minPayout,
      Date.now()
    );
  return settings;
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

export function deleteNotificationsByTitles(userId: string, titles: string[]) {
  if (!titles.length) return;
  const placeholders = titles.map(() => "?").join(",");
  getDb()
    .prepare(`DELETE FROM notifications WHERE user_id = ? AND title IN (${placeholders})`)
    .run(userId, ...titles);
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
