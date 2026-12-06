import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAdminUserDetail, currentAdmin } from "@/lib/admin";
import { hashPassword, isSameOrigin } from "@/lib/auth";
import {
  addNotification,
  appendAudit,
  deleteSessionsForUser,
  findUserById,
  getProfile,
  listActiveRunsForUser,
  setUserPassword,
  setUserRole,
  setUserStatus,
  stopRun,
  updateProfile,
} from "@/lib/db";
import { deleteDerivConnection } from "@/lib/deriv/store";
import { settleOpenTrades } from "@/lib/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("suspend"), reason: z.string().trim().min(1).max(200) }),
  z.object({ action: z.literal("reactivate") }),
  z.object({ action: z.literal("set_role"), role: z.enum(["admin", "user"]) }),
  z.object({ action: z.literal("revoke_sessions") }),
  z.object({ action: z.literal("reset_password") }),
  z.object({
    action: z.literal("adjust_balance"),
    delta: z.number().min(-100_000).max(100_000),
    reason: z.string().trim().max(200).default(""),
  }),
  z.object({ action: z.literal("stop_bots") }),
  z.object({ action: z.literal("disconnect_deriv") }),
  z.object({
    action: z.literal("notify"),
    title: z.string().trim().min(1).max(100),
    body: z.string().trim().min(1).max(400),
  }),
]);

async function stopAllRuns(userId: string) {
  const active = listActiveRunsForUser(userId);
  for (const run of active) {
    try {
      await settleOpenTrades(run.id);
    } catch {
      // A broker-side close can fail; stopping the run is still the safe action.
    }
    stopRun(run.id);
  }
  return active.length;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await context.params;
  const user = buildAdminUserDetail(id);
  if (!user) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ user });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { id } = await context.params;
  const target = findUserById(id);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const action = parsed.data;

  if (
    id === admin.id &&
    (action.action === "suspend" ||
      action.action === "revoke_sessions" ||
      (action.action === "set_role" && action.role === "user"))
  ) {
    return NextResponse.json(
      { error: "self_lockout", message: "You cannot suspend or sign out the admin account you are using." },
      { status: 409 }
    );
  }

  if (target.role === "super_admin" && action.action === "set_role") {
    return NextResponse.json(
      { error: "super_admin_protected", message: "The super admin role cannot be changed." },
      { status: 409 }
    );
  }

  if (
    target.role === "super_admin" &&
    admin.id !== target.id &&
    (action.action === "suspend" ||
      action.action === "reset_password" ||
      action.action === "revoke_sessions" ||
      action.action === "disconnect_deriv")
  ) {
    return NextResponse.json(
      { error: "super_admin_protected", message: "Only the super admin can manage this account." },
      { status: 409 }
    );
  }

  if (action.action === "suspend") {
    setUserStatus(id, "suspended", action.reason);
    deleteSessionsForUser(id);
    const stopped = await stopAllRuns(id);
    addNotification({
      userId: id,
      kind: "risk",
      title: "Account paused",
      body: "Somnia support paused this account. Contact support if you think this is a mistake.",
      meta: { source: "admin", stoppedRuns: stopped },
    });
    appendAudit({
      actor: admin.email,
      action: "user_suspended",
      target: `user:${id}`,
      meta: { reason: action.reason, stoppedRuns: stopped },
    });
    return NextResponse.json({ ok: true, stoppedRuns: stopped });
  }

  if (action.action === "reactivate") {
    setUserStatus(id, "active");
    addNotification({
      userId: id,
      kind: "welcome",
      title: "Account restored",
      body: "Your Somnia account is active again. Sign in and pick up where you left off.",
      meta: { source: "admin" },
    });
    appendAudit({ actor: admin.email, action: "user_reactivated", target: `user:${id}` });
    return NextResponse.json({ ok: true });
  }

  if (action.action === "set_role") {
    setUserRole(id, action.role);
    appendAudit({
      actor: admin.email,
      action: "user_role_changed",
      target: `user:${id}`,
      meta: { role: action.role, email: target.email },
    });
    return NextResponse.json({ ok: true });
  }

  if (action.action === "revoke_sessions") {
    deleteSessionsForUser(id);
    appendAudit({ actor: admin.email, action: "user_sessions_revoked", target: `user:${id}` });
    return NextResponse.json({ ok: true });
  }

  if (action.action === "reset_password") {
    const tempPassword = randomBytes(9).toString("base64url").slice(0, 12);
    setUserPassword(id, await hashPassword(tempPassword));
    deleteSessionsForUser(id);
    addNotification({
      userId: id,
      kind: "risk",
      title: "Password reset by support",
      body: "Your password was reset. Sign in with the temporary password sent by support, then change it.",
      meta: { source: "admin" },
    });
    appendAudit({
      actor: admin.email,
      action: "user_password_reset",
      target: `user:${id}`,
      meta: { sessionsRevoked: true },
    });
    return NextResponse.json({ ok: true, tempPassword });
  }

  if (action.action === "adjust_balance") {
    const profile = getProfile(id);
    const current = profile?.starting_balance ?? 1000;
    const next = Math.max(0, Math.round((current + action.delta) * 100) / 100);
    updateProfile(id, { starting_balance: next });
    addNotification({
      userId: id,
      kind: "welcome",
      title: "Practice balance updated",
      body: `Support adjusted your practice balance by ${action.delta >= 0 ? "+" : ""}$${action.delta.toFixed(2)}.`,
      meta: { source: "admin", reason: action.reason },
    });
    appendAudit({
      actor: admin.email,
      action: "user_balance_adjusted",
      target: `user:${id}`,
      meta: { delta: action.delta, from: current, to: next, reason: action.reason },
    });
    return NextResponse.json({ ok: true, startingBalance: next });
  }

  if (action.action === "stop_bots") {
    const stopped = await stopAllRuns(id);
    addNotification({
      userId: id,
      kind: "stopped",
      title: "Bots stopped by support",
      body: `${stopped} active bot${stopped === 1 ? "" : "s"} stopped. Your balance is unchanged.`,
      meta: { source: "admin" },
    });
    appendAudit({
      actor: admin.email,
      action: "user_bots_stopped",
      target: `user:${id}`,
      meta: { stopped },
    });
    return NextResponse.json({ ok: true, stoppedRuns: stopped });
  }

  if (action.action === "disconnect_deriv") {
    const stopped = await stopAllRuns(id);
    deleteDerivConnection(id);
    addNotification({
      userId: id,
      kind: "risk",
      title: "Deriv connection removed",
      body: "Support disconnected Deriv and stopped active bots. Reconnect when you are ready.",
      meta: { source: "admin" },
    });
    appendAudit({
      actor: admin.email,
      action: "user_deriv_disconnected",
      target: `user:${id}`,
      meta: { stoppedRuns: stopped },
    });
    return NextResponse.json({ ok: true, stoppedRuns: stopped });
  }

  if (action.action === "notify") {
    addNotification({
      userId: id,
      kind: "welcome",
      title: action.title,
      body: action.body,
      meta: { source: "admin" },
    });
    appendAudit({
      actor: admin.email,
      action: "user_notified",
      target: `user:${id}`,
      meta: { title: action.title },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "unsupported_action" }, { status: 400 });
}
