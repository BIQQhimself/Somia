import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { appendAudit, getRiskSettings, saveRiskSettings } from "@/lib/db";
import { HARD_CAPS, normalizeRiskSettings } from "@/lib/engine-v2/risk";

export const runtime = "nodejs";

const schema = z.object({
  stakeMode: z.enum(["fixed", "percent"]),
  stakeValue: z.number().positive(),
  dailyLossLimitPct: z.number().positive(),
  maxStakePerTrade: z.number().positive().optional(),
  maxConcurrentTrades: z.number().int().positive().optional(),
  maxExposurePct: z.number().positive().optional(),
  minPayout: z.number().positive().optional(),
});

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ settings: getRiskSettings(user.id), caps: HARD_CAPS });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const settings = normalizeRiskSettings({ ...getRiskSettings(user.id), ...parsed.data });
  saveRiskSettings(user.id, settings);
  appendAudit({
    actor: user.email,
    action: "risk_settings_updated",
    target: user.id,
    meta: { settings },
  });
  return NextResponse.json({ ok: true, settings });
}
