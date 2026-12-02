import "server-only";
import { currentUser } from "./auth";
import {
  listActiveRuns,
  listAudit,
  listComboValidation,
  listControlTrades,
  listKillSwitches,
  listOpenDerivTrades,
  listParameterProposals,
  listParameterSets,
  listAnalyticsTrades,
  getActiveParameterSet,
} from "./db";
import { analyticsForEnvironment } from "./engine-v2/service";
import { HARD_CAPS } from "./engine-v2/risk";
import { marketFeed } from "./market";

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

export async function currentAdmin() {
  const user = await currentUser();
  if (!user || !isAdminEmail(user.email)) return null;
  return user;
}

function parseProposal(row: ReturnType<typeof listParameterProposals>[number]) {
  return {
    id: row.id,
    baseVersion: row.base_version,
    parameters: JSON.parse(row.parameters_json || "{}"),
    evidence: JSON.parse(row.evidence_json || "{}"),
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  };
}

export function buildAdminOverview() {
  const practice = analyticsForEnvironment("practice");
  const demo = analyticsForEnvironment("demo");
  const trades = listAnalyticsTrades();
  const controls = listControlTrades();
  const active = getActiveParameterSet();
  const feed = marketFeed().status();
  return {
    generatedAt: Date.now(),
    caps: HARD_CAPS,
    activeParameters: {
      id: active.id,
      version: active.version,
      parameters: JSON.parse(active.parameters_json || "{}"),
      activatedAt: active.activated_at,
    },
    parameterSets: listParameterSets().map((row) => ({
      id: row.id,
      version: row.version,
      parameters: JSON.parse(row.parameters_json || "{}"),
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
      evidence: JSON.parse(row.evidence_json || "{}"),
      updatedAt: row.updated_at,
    })),
    killSwitches: listKillSwitches(),
    audit: listAudit(100).map((row) => ({
      ...row,
      meta: JSON.parse(row.meta_json || "{}"),
    })),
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
    },
  };
}
