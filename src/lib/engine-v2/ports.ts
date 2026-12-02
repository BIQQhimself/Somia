import type {
  Candidate,
  GateDecision,
  MarketInfo,
  RiskDecision,
  RiskRequest,
  Selection,
  Signal,
  StrategyKind,
  Tick,
} from "./types";

export interface MarketDataPort {
  markets(): MarketInfo[];
  ticks(symbol: string, count?: number): Tick[];
  last(symbol: string): Tick | null;
  source(): "simulated" | "deriv";
}

export interface SignalPort {
  strategyKind: StrategyKind;
  generate(ticks: Tick[]): Signal | null;
}

export interface SelectorPort {
  select(input: {
    botSlug: string;
    strategyKind: StrategyKind;
    durationSec: number;
    riskScore: number;
    signals: { market: MarketInfo; signal: Signal }[];
    now?: number;
  }): Selection | null;
  candidates(input: {
    botSlug: string;
    strategyKind: StrategyKind;
    durationSec: number;
    riskScore: number;
    signals: { market: MarketInfo; signal: Signal }[];
    now?: number;
  }): Candidate[];
}

export interface RiskManagerPort {
  decide(input: RiskRequest): RiskDecision;
}

export interface ExecutionRequest {
  runId: string;
  userId: string;
  selection: Selection;
  stake: number;
  entryPrice: number;
  closesAt: number;
  reason: string;
}

export interface ExecutionResult {
  tradeId: string;
  broker: "simulated" | "deriv";
  contractId?: number | null;
}

export interface ExecutorPort {
  open(input: ExecutionRequest): Promise<ExecutionResult>;
  close(input: { tradeId: string }): Promise<void>;
}

export interface AnalyticsPort {
  record(trade: {
    botSlug: string;
    selection: Selection;
    stake: number;
    pnl: number;
    outcome: "win" | "loss";
    closedAt: number;
    environment: "practice" | "demo" | "real";
  }): void;
  gate(comboKey: string): GateDecision;
}
