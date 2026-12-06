import type { RiskGuardState } from "./gamification";
import type { DerivConnectionDTO } from "./deriv/dto";

export type EquityPoint = { t: number; v: number };

export type RunDTO = {
  id: string;
  botSlug: string;
  status: "running" | "stopped";
  riskTier: string;
  minPayout: number;
  executionMode: "simulated" | "deriv";
  derivAccountId: string | null;
  derivAccountType: "demo" | "real" | null;
  stake: number;
  pnl: number;
  wins: number;
  losses: number;
  trades: number;
  winRate: number;
  peakPnl: number;
  maxDrawdown: number;
  riskLevel: number;
  guard: RiskGuardState;
  equity: EquityPoint[];
  startedAt: number;
  lastTradeAt: number | null;
  lastTrade: { outcome: "win" | "loss"; pnl: number; closedAt: number } | null;
  nextTradeIn: number;
  symbol: string;
  marketLabel: string;
  contractType: string | null;
  quote: { quote: number; epoch: number; digit: number; source: string } | null;
  openTrade: {
    direction: string;
    stake: number;
    entryPrice: number;
    closesAt: number;
    closesIn: number;
    reason: string | null;
    quality: number;
    partial: boolean;
    partialReason: string | null;
  } | null;
  openTradeDetail: TradeDTO | null;
};

export type NotificationDTO = {
  id: string;
  kind: string;
  title: string;
  body: string;
  meta: Record<string, unknown>;
  read: boolean;
  created_at: number;
};

export type AccountMode = "practice" | "real";

export type AccountDTO = {
  loginid: string;
  currency: string;
  balance: number;
  isVirtual: boolean;
  mode: "deriv" | "demo";
  activeMode: AccountMode;
  accountType: AccountMode;
  tokenLast4: string | null;
  connectedAt: number;
};

export type DashboardData = {
  user: { id: string; name: string; email: string };
  profile: {
    onboarded: boolean;
    experience: string | null;
    goal: string | null;
    riskComfort: string | null;
    capital: number;
    startingBalance: number;
    streak: number;
    longestStreak: number;
    badges: string[];
    notifyPush: boolean;
    riskSettings: {
      stakeMode: "fixed" | "percent";
      stakeValue: number;
      dailyLossLimitPct: number;
      maxStakePerTrade: number;
      maxConcurrentTrades: number;
      maxExposurePct: number;
    };
  };
  account: AccountDTO | null;
  deriv: DerivConnectionDTO;
  dataSource: "deriv" | "simulated";
  stats: {
    balance: number;
    startingBalance: number;
    totalPnl: number;
    todayPnl: number;
    todayTrades: number;
    totalTrades: number;
    winRate: number;
    weekTrades: number;
    activeCount: number;
    streak: number;
  };
  equity: EquityPoint[];
  runs: RunDTO[];
  recentTrades: TradeDTO[];
  notifications: NotificationDTO[];
  unread: number;
  platform: {
    maintenanceMode: boolean;
    maintenanceMessage: string;
    maxBots: number;
    shareEnabled: boolean;
  };
  feed: { source: "simulated" | "deriv"; symbols: string[]; derivConnected: boolean };
  serverDay: string;
  now: number;
};

export type TradeDTO = {
  id: string;
  botSlug: string;
  botName: string;
  symbol: string;
  direction: string;
  stake: number;
  entryPrice: number;
  exitPrice: number | null;
  outcome: "win" | "loss" | null;
  pnl: number;
  digit: number | null;
  entryReason: string | null;
  exitReason: string | null;
  signalQuality: number;
  partialPnl: number;
  remainingStake: number | null;
  broker: "simulated" | "deriv";
  accountId: string | null;
  contractId: number | null;
  marketLabel: string | null;
  contractType: string | null;
  expectedWinProb: number | null;
  expectedPayout: number | null;
  expectedEv: number | null;
  actualEv: number | null;
  environment: "practice" | "demo" | "real" | "control";
  comboKey: string | null;
  durationSec: number | null;
  openedAt: number;
  closesAt: number;
  closedAt: number | null;
};
