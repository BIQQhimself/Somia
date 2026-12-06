import type { UserRole } from "./db";
import type { PlatformSettings } from "./platform";

export type AdminSettings = PlatformSettings;

export type AdminUserSummary = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: "active" | "suspended";
  createdAt: number;
  lastLoginAt: number | null;
  suspendedAt: number | null;
  suspendedReason: string | null;
  onboarded: boolean;
  capital: number;
  startingBalance: number;
  sessions: number;
  activeRuns: number;
  totalRuns: number;
  trades: number;
  openTrades: number;
  turnover: number;
  pnl: number;
  lastTradeAt: number | null;
  derivAccounts: number;
  derivBalance: number;
  unread: number;
};

export type AdminSession = {
  id: string;
  createdAt: number;
  expiresAt: number;
};

export type AdminDerivAccount = {
  id: string;
  accountId: string;
  accountType: "demo" | "real";
  currency: string;
  balance: number;
  status: string;
  enabled: boolean;
  realOptInAt: number | null;
  lastSyncedAt: number | null;
};

export type AdminNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: number;
};

export type AdminAuditEntry = {
  id: string;
  actor: string;
  action: string;
  target: string;
  createdAt: number;
  meta: Record<string, unknown>;
};

export type AdminRunSummary = {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  botSlug: string;
  botName: string;
  status: "running" | "stopped";
  riskTier: string;
  stake: number;
  pnl: number;
  wins: number;
  losses: number;
  trades: number;
  openTrades: number;
  executionMode: "simulated" | "deriv";
  derivAccountId: string | null;
  guardNote: string;
  startedAt: number;
  lastTradeAt: number | null;
};

export type AdminTradeSummary = {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  runId: string;
  botSlug: string | null;
  botName: string;
  symbol: string;
  marketLabel: string;
  contractType: string | null;
  direction: string;
  stake: number;
  entryPrice: number;
  exitPrice: number | null;
  outcome: "win" | "loss" | null;
  pnl: number;
  environment: string;
  broker: string;
  state: "open" | "closed";
  openedAt: number;
  closedAt: number | null;
  durationSec: number | null;
  accountId: string | null;
  contractId: number | null;
  expectedPayout: number | null;
  signalQuality: number;
};

export type AdminUserDetail = AdminUserSummary & {
  profile: {
    experience: string | null;
    goal: string | null;
    riskComfort: string | null;
    notifyPush: boolean;
    streak: number;
    longestStreak: number;
  } | null;
  risk: {
    stakeMode: string;
    stakeValue: number;
    dailyLossLimitPct: number;
    maxStakePerTrade: number;
    maxConcurrentTrades: number;
    maxExposurePct: number;
    minPayout: number;
  };
  sessionsList: AdminSession[];
  derivAccountsList: AdminDerivAccount[];
  runs: AdminRunSummary[];
  recentTrades: AdminTradeSummary[];
  notifications: AdminNotification[];
  audit: AdminAuditEntry[];
};

export type AdminBotPerformance = {
  slug: string;
  name: string;
  activeRuns: number;
  totalRuns: number;
  trades: number;
  winRate: number;
  pnl: number;
  turnover: number;
};

export type AdminRiskEvent = {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  kind: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: number;
};

export type AdminOverview = {
  generatedAt: number;
  metrics: {
    users: number;
    realUsers: number;
    demoUsers: number;
    activeUsers: number;
    newUsers7d: number;
    suspendedUsers: number;
    activeRuns: number;
    openTrades: number;
    closedTrades: number;
    turnover: number;
    clientPnl: number;
    winRate: number;
    derivConnections: number;
    realAccounts: number;
    demoAccounts: number;
    riskEvents: number;
  };
  series: Array<{ day: string; label: string; signups: number; turnover: number; pnl: number }>;
  recentUsers: AdminUserSummary[];
  recentTrades: AdminTradeSummary[];
  bots: AdminBotPerformance[];
  riskEvents: AdminRiskEvent[];
  settings: AdminSettings;
  health: {
    feedSource: string;
    derivConnected: boolean;
    symbols: number;
    activeRuns: number;
    openLiveTrades: number;
    closedTrades: number;
    demoClosedTrades: number;
    practiceClosedTrades: number;
    controlTrades: number;
    activeParameterVersion: number;
    database: "ok" | "error";
  };
  engine: {
    caps: Record<string, number>;
    activeParameters: {
      id: string;
      version: number;
      parameters: Record<string, number>;
      activatedAt: number | null;
    };
    parameterSets: Array<{
      id: string;
      version: number;
      status: string;
      parameters: Record<string, number>;
      createdAt: number;
      activatedAt: number | null;
    }>;
    proposals: Array<{
      id: string;
      baseVersion: number;
      parameters: Record<string, number>;
      evidence: Record<string, unknown>;
      status: string;
      reviewedBy: string | null;
      reviewedAt: number | null;
      createdAt: number;
    }>;
    analytics: {
      practice: AdminAnalyticsRow[];
      demo: AdminAnalyticsRow[];
    };
    controlSummary: { trades: number; wins: number };
    validation: Array<{
      comboKey: string;
      outOfSamplePassed: boolean;
      evidence: Record<string, unknown>;
      updatedAt: number;
    }>;
    killSwitches: Array<{ scope: string; key: string; enabled: number; reason: string; updatedAt: number }>;
    audit: AdminAuditEntry[];
  };
};

export type AdminAnalyticsRow = {
  comboKey: string;
  trades: number;
  winRate: number;
  expectancy: number;
  expectancyLowerBound: number;
  profitFactor: number;
  controlTrades: number;
  controlPValue: number;
  outOfSamplePassed: boolean;
  gate: { eligible: boolean; reasons: string[] };
};
