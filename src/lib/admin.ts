import "server-only";
import { currentUser } from "./auth";
import { BOTS, getBot } from "./bots";
import {
  getActiveParameterSet,
  getAdminUserSummary,
  getDb,
  getPlatformSettings,
  getProfile,
  getRiskSettings,
  listActiveRuns,
  listAdminRiskEvents,
  listAdminRuns,
  listAdminTrades,
  listAdminUsers,
  listAnalyticsTrades,
  listAudit,
  listComboValidation,
  listControlTrades,
  listKillSwitches,
  listNotifications,
  listOpenDerivTrades,
  listParameterProposals,
  listParameterSets,
  listRuns,
  listSessionsForUser,
  type AdminRiskEventRow,
  type AdminRunRow,
  type AdminTradeRow,
  type AdminUserRow,
  type UserRow,
} from "./db";
import { listDerivTradingAccounts } from "./deriv/store";
import { analyticsForEnvironment } from "./engine-v2/service";
import { HARD_CAPS } from "./engine-v2/risk";
import { marketFeed } from "./market";
import type {
  AdminAuditEntry,
  AdminBotPerformance,
  AdminOverview,
  AdminRiskEvent,
  AdminRunSummary,
  AdminTradeSummary,
  AdminUserDetail,
  AdminUserSummary,
} from "./admin-types";

const DAY = 86_400_000;

export function adminEmails() {
  return new Set(
    (process.env.SOMNIA_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isAdminEmail(email: string) {
  return adminEmails().has(email.toLowerCase());
}

export function isAdminUser(user: Pick<UserRow, "email" | "role">) {
  return isAdminEmail(user.email) || user.role === "admin" || user.role === "super_admin";
}

export async function currentAdmin() {
  const user = await currentUser();
  if (!user || !isAdminUser(user)) return null;
  return user;
}

function parseJson(value: string | null | undefined) {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function parseProposal(row: ReturnType<typeof listParameterProposals>[number]) {
  return {
    id: row.id,
    baseVersion: row.base_version,
    parameters: JSON.parse(row.parameters_json || "{}") as Record<string, number>,
    evidence: parseJson(row.evidence_json),
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  };
}

function mapAudit(row: ReturnType<typeof listAudit>[number]): AdminAuditEntry {
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    target: row.target,
    createdAt: row.created_at,
    meta: parseJson(row.meta_json),
  };
}

function mapUser(row: AdminUserRow): AdminUserSummary {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    suspendedAt: row.suspended_at,
    suspendedReason: row.suspended_reason,
    onboarded: Boolean(row.onboarded),
    capital: row.capital,
    startingBalance: row.starting_balance,
    sessions: row.sessions,
    activeRuns: row.active_runs,
    totalRuns: row.total_runs,
    trades: row.trades,
    openTrades: row.open_trades,
    turnover: row.turnover,
    pnl: row.pnl,
    lastTradeAt: row.last_trade_at,
    derivAccounts: row.deriv_accounts,
    derivBalance: row.deriv_balance,
    unread: row.unread,
  };
}

function mapTrade(row: AdminTradeRow): AdminTradeSummary {
  const bot = getBot(row.bot_slug ?? "");
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    userName: row.user_name,
    runId: row.run_id,
    botSlug: row.bot_slug,
    botName: bot?.name ?? "Somnia bot",
    symbol: row.symbol,
    marketLabel: row.market_label ?? row.symbol,
    contractType: row.contract_type,
    direction: row.direction,
    stake: row.stake,
    entryPrice: row.entry_price,
    exitPrice: row.exit_price,
    outcome: row.outcome,
    pnl: row.pnl,
    environment: row.environment,
    broker: row.broker,
    state: row.closed_at ? "closed" : "open",
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    durationSec: row.duration_sec,
    accountId: row.account_id,
    contractId: row.contract_id,
    expectedPayout: row.expected_payout,
    signalQuality: Math.round(row.signal_quality ?? 0),
  };
}

function mapRun(row: AdminRunRow): AdminRunSummary {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    userName: row.user_name,
    botSlug: row.bot_slug,
    botName: getBot(row.bot_slug)?.name ?? "Somnia bot",
    status: row.status,
    riskTier: row.risk_tier,
    stake: row.stake,
    pnl: row.pnl,
    wins: row.wins,
    losses: row.losses,
    trades: row.trades,
    openTrades: row.open_trades,
    executionMode: row.execution_mode,
    derivAccountId: row.deriv_account_id,
    guardNote: row.guard_note,
    startedAt: row.started_at,
    lastTradeAt: row.last_trade_at,
  };
}

function mapRiskEvent(row: AdminRiskEventRow): AdminRiskEvent {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    userName: row.user_name,
    kind: row.kind,
    title: row.title,
    body: row.body,
    read: Boolean(row.read),
    createdAt: row.created_at,
  };
}

function dailySeries(days: number) {
  const now = Date.now();
  const keys = Array.from({ length: days }, (_, index) =>
    new Date(now - (days - 1 - index) * DAY).toISOString().slice(0, 10)
  );
  const start = new Date(`${keys[0]}T00:00:00.000Z`).getTime();
  const db = getDb();

  const signups = new Map(
    (
      db
        .prepare(
          "SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY day"
        )
        .all(start) as Array<{ day: string; n: number }>
    ).map((row) => [row.day, Number(row.n) || 0])
  );
  const tradeRows = db
    .prepare(
      `SELECT date(closed_at / 1000, 'unixepoch') AS day,
        COALESCE(SUM(stake), 0) AS turnover, COALESCE(SUM(pnl), 0) AS pnl
       FROM trades WHERE closed_at IS NOT NULL AND closed_at >= ? GROUP BY day`
    )
    .all(start) as Array<{ day: string; turnover: number; pnl: number }>;
  const trades = new Map(tradeRows.map((row) => [row.day, row]));

  return keys.map((day) => ({
    day,
    label: new Date(`${day}T00:00:00.000Z`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }),
    signups: signups.get(day) ?? 0,
    turnover: Number(trades.get(day)?.turnover) || 0,
    pnl: Number(trades.get(day)?.pnl) || 0,
  }));
}

function botPerformance(): AdminBotPerformance[] {
  const db = getDb();
  return BOTS.map((bot) => {
    const runs = db
      .prepare(
        `SELECT COUNT(*) AS total_runs,
          COALESCE(SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END), 0) AS active_runs
         FROM bot_runs WHERE bot_slug = ?`
      )
      .get(bot.slug) as { total_runs: number; active_runs: number };
    const trades = db
      .prepare(
        `SELECT COUNT(*) AS trades,
          COALESCE(SUM(CASE WHEN t.outcome = 'win' THEN 1 ELSE 0 END), 0) AS wins,
          COALESCE(SUM(t.pnl), 0) AS pnl, COALESCE(SUM(t.stake), 0) AS turnover
         FROM trades t JOIN bot_runs r ON r.id = t.run_id
         WHERE r.bot_slug = ? AND t.closed_at IS NOT NULL`
      )
      .get(bot.slug) as { trades: number; wins: number; pnl: number; turnover: number };
    return {
      slug: bot.slug,
      name: bot.name,
      activeRuns: Number(runs.active_runs) || 0,
      totalRuns: Number(runs.total_runs) || 0,
      trades: Number(trades.trades) || 0,
      winRate: trades.trades ? (Number(trades.wins) || 0) / trades.trades : 0,
      pnl: Number(trades.pnl) || 0,
      turnover: Number(trades.turnover) || 0,
    };
  });
}

export function buildAdminOverview(): AdminOverview {
  const practice = analyticsForEnvironment("practice");
  const demo = analyticsForEnvironment("demo");
  const trades = listAnalyticsTrades();
  const controls = listControlTrades();
  const active = getActiveParameterSet();
  const feed = marketFeed().status();
  const db = getDb();
  const now = Date.now();

  const userStats = db
    .prepare(
      `SELECT COUNT(*) AS users,
        COALESCE(SUM(CASE WHEN email LIKE '%@somnia.demo' THEN 1 ELSE 0 END), 0) AS demo_users,
        COALESCE(SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END), 0) AS suspended_users,
        COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS new_users
       FROM users`
    )
    .get(now - 7 * DAY) as {
    users: number;
    demo_users: number;
    suspended_users: number;
    new_users: number;
  };
  const activeUsers = db
    .prepare("SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE expires_at > ?")
    .get(now) as { n: number };
  const tradeStats = db
    .prepare(
      `SELECT COUNT(*) AS closed,
        COALESCE(SUM(stake), 0) AS turnover, COALESCE(SUM(pnl), 0) AS pnl,
        COALESCE(SUM(CASE WHEN outcome = 'win' THEN 1 ELSE 0 END), 0) AS wins
       FROM trades WHERE closed_at IS NOT NULL`
    )
    .get() as { closed: number; turnover: number; pnl: number; wins: number };
  const openTrades = db
    .prepare("SELECT COUNT(*) AS n FROM trades WHERE closed_at IS NULL")
    .get() as { n: number };
  const derivConnections = db
    .prepare("SELECT COUNT(*) AS n FROM deriv_connections WHERE status = 'connected'")
    .get() as { n: number };
  const derivAccounts = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN account_type = 'real' AND status = 'active' THEN 1 ELSE 0 END), 0) AS real_accounts,
        COALESCE(SUM(CASE WHEN account_type = 'demo' AND status = 'active' THEN 1 ELSE 0 END), 0) AS demo_accounts
       FROM deriv_trading_accounts`
    )
    .get() as { real_accounts: number; demo_accounts: number };
  const riskEvents = db
    .prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'risk'")
    .get() as { n: number };

  let database: "ok" | "error" = "ok";
  try {
    db.prepare("SELECT 1").get();
  } catch {
    database = "error";
  }

  return {
    generatedAt: now,
    metrics: {
      users: Number(userStats.users) || 0,
      realUsers: (Number(userStats.users) || 0) - (Number(userStats.demo_users) || 0),
      demoUsers: Number(userStats.demo_users) || 0,
      activeUsers: Number(activeUsers.n) || 0,
      newUsers7d: Number(userStats.new_users) || 0,
      suspendedUsers: Number(userStats.suspended_users) || 0,
      activeRuns: listActiveRuns().length,
      openTrades: Number(openTrades.n) || 0,
      closedTrades: Number(tradeStats.closed) || 0,
      turnover: Number(tradeStats.turnover) || 0,
      clientPnl: Number(tradeStats.pnl) || 0,
      winRate: tradeStats.closed ? (Number(tradeStats.wins) || 0) / tradeStats.closed : 0,
      derivConnections: Number(derivConnections.n) || 0,
      realAccounts: Number(derivAccounts.real_accounts) || 0,
      demoAccounts: Number(derivAccounts.demo_accounts) || 0,
      riskEvents: Number(riskEvents.n) || 0,
    },
    series: dailySeries(14),
    recentUsers: listAdminUsers({ limit: 6 }).map(mapUser),
    recentTrades: listAdminTrades({ limit: 8 }).map(mapTrade),
    bots: botPerformance(),
    riskEvents: listAdminRiskEvents(8).map(mapRiskEvent),
    settings: getPlatformSettings(),
    health: {
      feedSource: feed.source,
      derivConnected: feed.derivConnected,
      symbols: feed.symbols.length,
      activeRuns: listActiveRuns().length,
      openLiveTrades: listOpenDerivTrades().length,
      closedTrades: trades.length,
      demoClosedTrades: demo.reduce((sum, item) => sum + item.trades, 0),
      practiceClosedTrades: practice.reduce((sum, item) => sum + item.trades, 0),
      controlTrades: controls.length,
      activeParameterVersion: active.version,
      database,
    },
    engine: {
      caps: HARD_CAPS,
      activeParameters: {
        id: active.id,
        version: active.version,
        parameters: JSON.parse(active.parameters_json || "{}") as Record<string, number>,
        activatedAt: active.activated_at,
      },
      parameterSets: listParameterSets().map((row) => ({
        id: row.id,
        version: row.version,
        parameters: JSON.parse(row.parameters_json || "{}") as Record<string, number>,
        status: row.status,
        createdAt: row.created_at,
        activatedAt: row.activated_at,
      })),
      proposals: listParameterProposals().map(parseProposal),
      analytics: { practice, demo },
      controlSummary: {
        trades: controls.length,
        wins: controls.filter((trade) => trade.outcome === "win").length,
      },
      validation: listComboValidation().map((row) => ({
        comboKey: row.combo_key,
        outOfSamplePassed: Boolean(row.out_of_sample_passed),
        evidence: parseJson(row.evidence_json),
        updatedAt: row.updated_at,
      })),
      killSwitches: listKillSwitches().map((row) => ({
        scope: row.scope,
        key: row.key,
        enabled: row.enabled,
        reason: row.reason,
        updatedAt: row.updated_at,
      })),
      audit: listAudit(100).map(mapAudit),
    },
  };
}

export function buildAdminUserDetail(userId: string): AdminUserDetail | null {
  const user = getAdminUserSummary(userId);
  if (!user) return null;
  const profile = getProfile(userId);
  const risk = getRiskSettings(userId);
  const runs = listAdminRuns({ query: user.email, limit: 100 })
    .filter((run) => run.user_id === userId)
    .slice(0, 20)
    .map(mapRun);
  const trades = listAdminTrades({ query: user.email, limit: 100 })
    .filter((trade) => trade.user_id === userId)
    .slice(0, 20)
    .map(mapTrade);
  const audit = listAudit(250)
    .filter((row) => row.target.includes(userId) || row.meta_json.includes(userId))
    .slice(0, 20)
    .map(mapAudit);

  return {
    ...mapUser(user),
    profile: profile
      ? {
          experience: profile.experience,
          goal: profile.goal,
          riskComfort: profile.risk_comfort,
          notifyPush: Boolean(profile.notify_push),
          streak: profile.streak,
          longestStreak: profile.longest_streak,
        }
      : null,
    risk: {
      stakeMode: risk.stakeMode,
      stakeValue: risk.stakeValue,
      dailyLossLimitPct: risk.dailyLossLimitPct,
      maxStakePerTrade: risk.maxStakePerTrade,
      maxConcurrentTrades: risk.maxConcurrentTrades,
      maxExposurePct: risk.maxExposurePct,
      minPayout: risk.minPayout,
    },
    sessionsList: listSessionsForUser(userId).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    })),
    derivAccountsList: listDerivTradingAccounts(userId).map((row) => ({
      id: row.id,
      accountId: row.account_id,
      accountType: row.account_type,
      currency: row.currency,
      balance: row.balance,
      status: row.status,
      enabled: Boolean(row.enabled),
      realOptInAt: row.real_opt_in_at,
      lastSyncedAt: row.last_synced_at,
    })),
    runs,
    recentTrades: trades,
    notifications: listNotifications(userId, 20).map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      body: row.body,
      read: Boolean(row.read),
      createdAt: row.created_at,
    })),
    audit,
  };
}

export function listAdminUserRows(input: {
  query?: string;
  status?: string;
  role?: string;
  limit?: number;
}) {
  return listAdminUsers(input).map(mapUser);
}

export function listAdminTradeRows(input: {
  query?: string;
  environment?: string;
  outcome?: string;
  state?: string;
  limit?: number;
}) {
  return listAdminTrades(input).map(mapTrade);
}

export function listAdminRunRows(input: { status?: string; query?: string; limit?: number }) {
  return listAdminRuns(input).map(mapRun);
}

export function listAdminRiskEventRows(limit = 40) {
  return listAdminRiskEvents(limit).map(mapRiskEvent);
}

export function listAdminAuditRows(limit = 200) {
  return listAudit(limit).map(mapAudit);
}

export function listAdminNotificationsForUser(userId: string, limit = 30) {
  return listNotifications(userId, limit).map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    read: Boolean(row.read),
    createdAt: row.created_at,
  }));
}

export function listAdminRunsForUser(userId: string) {
  return listRuns(userId).map((row) => ({
    id: row.id,
    botSlug: row.bot_slug,
    status: row.status,
    pnl: row.pnl,
    trades: row.trades,
    startedAt: row.started_at,
  }));
}
