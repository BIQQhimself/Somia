import { NextResponse } from "next/server";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { addNotification, getRunByBot, stopRun } from "@/lib/db";
import { ensureEngine, settleOpenTrades } from "@/lib/engine";
import { getBot } from "@/lib/bots";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { slug } = await context.params;
  const bot = getBot(slug);
  const run = getRunByBot(user.id, slug);
  if (!bot || !run) {
    return NextResponse.json({ error: "That bot isn't running." }, { status: 404 });
  }

  ensureEngine();
  await settleOpenTrades(run.id);
  stopRun(run.id);

  addNotification({
    userId: user.id,
    kind: "stopped",
    title: `${bot.name} is off duty`,
    body:
      run.execution_mode === "deriv"
        ? "No new live orders will be placed. Any open Deriv contract settles on Deriv at expiry."
        : "Open positions were settled and your profit is safe. Start it again whenever you like.",
    meta: { runId: run.id, botSlug: bot.slug },
  });

  return NextResponse.json({ ok: true });
}
