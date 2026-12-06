import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin";
import { isSameOrigin } from "@/lib/auth";
import { addNotification, appendAudit, getRun, stopRun } from "@/lib/db";
import { settleOpenTrades } from "@/lib/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ action: z.enum(["stop", "settle"]) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { id } = await context.params;
  const run = getRun(id);
  if (!run) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  await settleOpenTrades(run.id);
  if (parsed.data.action === "stop") stopRun(run.id);

  addNotification({
    userId: run.user_id,
    kind: parsed.data.action === "stop" ? "stopped" : "risk",
    title: parsed.data.action === "stop" ? "Bot stopped by support" : "Position settled by support",
    body:
      parsed.data.action === "stop"
        ? "A bot run was stopped by Somnia support. Your balance is unchanged beyond the settled trades."
        : "An open position was settled by Somnia support.",
    meta: { source: "admin", runId: run.id },
  });
  appendAudit({
    actor: admin.email,
    action: parsed.data.action === "stop" ? "run_stopped" : "run_settled",
    target: `run:${run.id}`,
    meta: { userId: run.user_id, botSlug: run.bot_slug },
  });

  return NextResponse.json({ ok: true });
}
