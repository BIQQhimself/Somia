export type MarketClass = "synthetic" | "forex" | "crypto" | "commodity" | "index";

export type ContractType =
  | "CALL"
  | "PUT"
  | "DIGITEVEN"
  | "DIGITODD"
  | "MULTUP"
  | "MULTDOWN";

export type Direction = "Up" | "Down" | "Even" | "Odd";

export type StrategyKind = "trend" | "digit" | "breakout" | "spike" | "reversion";

export type Tick = { epoch: number; quote: number; digit: number };

export type MarketInfo = {
  symbol: string;
  label: string;
  marketClass: MarketClass;
  synthetic: boolean;
  contracts: ContractType[];
  payouts: Partial<Record<ContractType, number>>;
  volatility: number;
  base: number;
  decimals: number;
  session?: { openHour: number; closeHour: number; weekdaysOnly: boolean };
  source: "catalog" | "deriv";
};

export type Signal = {
  direction: Direction;
  quality: number;
  reason: string;
  strategy: StrategyKind;
  evidence: string[];
};

export type SelectionScore = {
  signalQuality: number;
  volatilityFit: number;
  payoutExpectancy: number;
  historicalExpectancy: number;
  syntheticPenalty: number;
  durationPenalty: number;
  total: number;
  reasons: string[];
};

export type Candidate = {
  market: MarketInfo;
  contractType: ContractType;
  durationSec: number;
  durationUnit: "s" | "t";
  signal: Signal;
  payout: number;
  breakevenWinRate: number;
  estimatedWinRate: number;
  estimateSource: "prior" | "measured";
  estimatedExpectancy: number;
  sampleTrades: number;
  score: SelectionScore;
};

export type Selection = Candidate & {
  comboKey: string;
  expectedValue: number;
  safetyMargin: number;
  liveProbe?: boolean;
};

export type ComboStats = {
  comboKey: string;
  trades: number;
  wins: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  expectancy: number;
  expectancyLowerBound: number;
  expectancyUpperBound: number;
  profitFactor: number;
  maxDrawdown: number;
  recentTrades: number;
  recentExpectancy: number;
  recentLowerBound: number;
  controlTrades: number;
  controlWinRate: number;
  controlExpectancy: number;
  controlPValue: number;
  outOfSamplePassed: boolean;
  lastTradeAt: number | null;
};

export type GateDecision = {
  comboKey: string;
  eligible: boolean;
  reasons: string[];
  stats: ComboStats | null;
};

export type RiskSettings = {
  stakeMode: "fixed" | "percent";
  stakeValue: number;
  dailyLossLimitPct: number;
  maxStakePerTrade: number;
  maxConcurrentTrades: number;
  maxExposurePct: number;
  minPayout: number;
};

export type OpenPosition = {
  comboKey: string;
  symbol: string;
  stake: number;
  correlationGroup: string;
};

export type RiskRequest = {
  balance: number;
  baseStake: number;
  quality: number;
  volatility: number;
  guardLevel: number;
  consecutiveLosses: number;
  dailyPnl: number;
  settings: RiskSettings;
  openPositions: OpenPosition[];
  candidate: Pick<Selection, "comboKey" | "market" | "estimatedExpectancy" | "payout" | "estimatedWinRate">;
  minWinRate?: number;
};

export type RiskDecision =
  | { allowed: true; stake: number; reasons: string[]; exposureAfter: number }
  | { allowed: false; stake: 0; reasons: string[]; exposureAfter: number };

export type TradeOutcome = {
  win: boolean;
  exitPrice: number;
  digit: number;
  pnl: number;
};

export type AnalyticsTrade = {
  botSlug: string;
  symbol: string;
  contractType: string;
  durationSec: number;
  stake: number;
  pnl: number;
  outcome: "win" | "loss";
  closedAt: number;
  environment: "practice" | "demo" | "real" | "control";
  control?: boolean;
};

export type ControlTrade = {
  comboKey: string;
  botSlug: string;
  symbol: string;
  contractType: string;
  durationSec: number;
  stake: number;
  pnl: number;
  outcome: "win" | "loss";
  closedAt: number;
};

export type ParameterBounds = Record<string, { min: number; max: number; step: number }>;

export type ParameterProposal = {
  id: string;
  baseVersion: number;
  parameters: Record<string, number>;
  evidence: {
    outOfSampleExpectancy: number;
    outOfSampleLowerBound: number;
    sampleTrades: number;
    note: string;
  };
  status: "pending" | "approved" | "rejected";
  createdAt: number;
};
