import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { addNotification, listRuns, stopRun } from "@/lib/db";
import { settleOpenTrades } from "@/lib/engine";
import { derivConnectionManager } from "@/lib/deriv/ws";
import {
  getActiveDerivAccount,
  getDerivTradingAccount,
  listDerivTradingAccounts,
  setActiveDerivAccount,
  setDerivTradingAccountEnabled,
} from "@/lib/deriv/store";

export const runtime = "nodejs";

const schema = z.object({
  enabled: z.boolean(),
  confirm: z.string().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ accountId: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { accountId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const account = getDerivTradingAccount(user.id, accountId);
  if (!account) return NextResponse.json({ error: "account_missing" }, { status: 404 });

  if (account.account_type === "real" && parsed.data.enabled) {
    if (parsed.data.confirm !== "ENABLE REAL TRADING") {
      return NextResponse.json(
        {
          error: "real_confirmation_required",
          message: "Type ENABLE REAL TRADING to confirm real-money execution.",
        },
        { status: 409 }
      );
    }
  }

  const wasActive = getActiveDerivAccount(user.id)?.account_id === accountId;
  setDerivTradingAccountEnabled(user.id, accountId, parsed.data.enabled);
  if (parsed.data.enabled) {
    setActiveDerivAccount(user.id, accountId);
  } else {
    derivConnectionManager().close(user.id, accountId);
    const liveRuns = listRuns(user.id).filter(
      (run) =>
        run.status === "running" &&
        run.execution_mode === "deriv" &&
        run.deriv_account_id === accountId
    );
    for (const run of liveRuns) {
      await settleOpenTrades(run.id);
      stopRun(run.id);
    }
    if (liveRuns.length) {
      addNotification({
        userId: user.id,
        kind: "risk",
        title: "Live bots paused",
        body: "Trading was switched off for this Deriv account. Open contracts were closed where possible; otherwise they settle on Deriv.",
        meta: { accountId, runs: liveRuns.length },
      });
    }
    if (wasActive) {
      const next = listDerivTradingAccounts(user.id).find((item) => item.enabled && item.account_id !== accountId);
      setActiveDerivAccount(user.id, next?.account_id ?? null);
    }
  }
  return NextResponse.json({ ok: true });
}
