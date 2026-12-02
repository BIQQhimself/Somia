import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin";
import { isSameOrigin } from "@/lib/auth";
import { appendAudit, createParameterProposal, getActiveParameterSet, setComboValidation } from "@/lib/db";
import { getBot } from "@/lib/bots";
import { walkForwardBacktest } from "@/lib/engine-v2/backtest";
import { findMarket } from "@/lib/engine-v2/markets";
import { comboKey } from "@/lib/engine-v2/selector";
import { proposeTuning } from "@/lib/engine-v2/tuning";
import { marketFeed } from "@/lib/market";

export const runtime = "nodejs";

const schema = z.object({
  botSlug: z.string().trim().min(1).max(40),
  symbol: z.string().trim().min(1).max(40),
  contractType: z.enum(["CALL", "PUT", "DIGITEVEN", "DIGITODD"]),
  durationSec: z.number().int().min(1).max(300),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const bot = getBot(parsed.data.botSlug);
  const market = findMarket(parsed.data.symbol);
  if (!bot || !market) return NextResponse.json({ error: "unknown_combo" }, { status: 404 });
  const ticks = marketFeed().snapshot(market.symbol, 5000);
  const result = walkForwardBacktest(ticks, {
    strategyKind: bot.strategyKind,
    contractType: parsed.data.contractType,
    durationSec: parsed.data.durationSec,
    payout: market.payouts[parsed.data.contractType] ?? 1.9,
    entryEveryTicks: 5,
    latencyTicks: 1,
    slippageBps: 2,
    minQuality: 70,
  });
  const key = comboKey(bot.slug, market.symbol, parsed.data.contractType, parsed.data.durationSec);
  setComboValidation({ comboKey: key, outOfSamplePassed: result.outOfSamplePassed, evidence: result });
  const active = getActiveParameterSet();
  const proposal = proposeTuning({
    current: JSON.parse(active.parameters_json || "{}"),
    evidence: {
      outOfSampleExpectancy: result.test.expectancy,
      outOfSampleLowerBound: result.test.expectancyLowerBound,
      sampleTrades: result.test.trades,
      note: result.reason,
    },
  });
  const created = proposal
    ? createParameterProposal({
        baseVersion: active.version,
        parameters: proposal.parameters,
        evidence: proposal.evidence,
      })
    : null;
  appendAudit({
    actor: admin.email,
    action: "backtest_validation",
    target: key,
    meta: {
      outOfSamplePassed: result.outOfSamplePassed,
      trades: result.test.trades,
      proposalId: created ?? null,
    },
  });
  return NextResponse.json({ ok: true, comboKey: key, result, proposal: created });
}
