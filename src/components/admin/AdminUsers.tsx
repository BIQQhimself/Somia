"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Bot,
  Check,
  ChevronRight,
  CircleDollarSign,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Search,
  ShieldBan,
  ShieldCheck,
  Unplug,
  UserRound,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import type { AdminUserDetail, AdminUserSummary } from "@/lib/admin-types";
import { cn, initials, money, timeAgo } from "@/lib/utils";
import { Badge, Button, Card, Empty, Input, Pnl, SectionHead, Select, TableShell, Th, dateOnly, dateTime, pct } from "./AdminUI";
import { adminFetch, errorText } from "./client";

type ConfirmState = { title: string; description: string; label: string; run: () => Promise<void> } | null;

export function AdminUsers({ onChanged }: { onChanged: () => void }) {
  const toast = useToast();
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [panel, setPanel] = useState<"suspend" | "balance" | "notify" | null>(null);
  const [reason, setReason] = useState("");
  const [delta, setDelta] = useState("");
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyBody, setNotifyBody] = useState("");
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [tempPassword, setTempPassword] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "150" });
      if (query.trim()) params.set("query", query.trim());
      if (status !== "all") params.set("status", status);
      if (role !== "all") params.set("role", role);
      const data = await adminFetch<{ users: AdminUserSummary[] }>(`/api/admin/users?${params}`);
      setUsers(data.users);
    } catch (error) {
      toast.error("Could not load users", errorText(error));
    } finally {
      setLoading(false);
    }
  }, [query, role, status, toast]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const data = await adminFetch<{ user: AdminUserDetail }>(`/api/admin/users/${id}`);
        setDetail(data.user);
      } catch (error) {
        toast.error("Could not load account", errorText(error));
      } finally {
        setDetailLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    const timer = setTimeout(() => void loadUsers(), 260);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function runAction(body: Record<string, unknown>) {
    if (!selectedId) return;
    setBusy(String(body.action));
    try {
      const result = await adminFetch<{ tempPassword?: string }>(`/api/admin/users/${selectedId}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (result.tempPassword) setTempPassword(result.tempPassword);
      toast.success("Account updated", "The action was recorded in the audit log.");
      setPanel(null);
      setReason("");
      setDelta("");
      setNotifyTitle("");
      setNotifyBody("");
      await Promise.all([loadUsers(), loadDetail(selectedId)]);
      onChanged();
    } catch (error) {
      toast.error("Action failed", errorText(error));
    } finally {
      setBusy("");
    }
  }

  async function stopRun(runId: string) {
    setBusy(runId);
    try {
      await adminFetch(`/api/admin/runs/${runId}`, {
        method: "POST",
        body: JSON.stringify({ action: "stop" }),
      });
      toast.success("Bot stopped", "Open positions were settled and the run was closed.");
      if (selectedId) await loadDetail(selectedId);
      await loadUsers();
      onChanged();
    } catch (error) {
      toast.error("Could not stop bot", errorText(error));
    } finally {
      setBusy("");
    }
  }

  const suspended = detail?.status === "suspended";

  return (
    <div className="space-y-4">
      <Card>
        <SectionHead
          eyebrow="Accounts & access"
          title="User management"
          description="Search accounts, inspect risk state, stop bots, reset access and pause abusive accounts."
          action={<Badge tone="neutral">{users.length} in view</Badge>}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, email or account id"
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Paused</option>
          </Select>
          <Select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="all">All roles</option>
            <option value="super_admin">Super admins</option>
            <option value="admin">Admins</option>
            <option value="user">Members</option>
          </Select>
          <Button tone="ghost" onClick={() => void loadUsers()} loading={loading}>Refresh</Button>
        </div>
      </Card>

      <Card className="p-0">
        {loading ? (
          <div className="grid place-items-center py-20 text-muted"><Loader2 size={20} className="animate-spin" /></div>
        ) : users.length ? (
          <TableShell minWidth={1040}>
            <thead>
              <tr>
                <Th>Account</Th>
                <Th>Status</Th>
                <Th>Bots</Th>
                <Th>Trades</Th>
                <Th>Net P&L</Th>
                <Th>Deriv</Th>
                <Th>Joined</Th>
                <Th>Last seen</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.id}
                  className="cursor-pointer transition hover:bg-white/[0.025]"
                  onClick={() => setSelectedId(user.id)}
                >
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.04] font-mono text-[9px] text-mint">
                        {initials(user.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[11.5px] font-medium text-white">{user.name}</p>
                          {user.role !== "user" ? (
                            <Badge tone="gold">{user.role === "super_admin" ? "super admin" : "admin"}</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 max-w-[220px] truncate text-[9.5px] text-faint">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <Badge tone={user.status === "active" ? "mint" : "rose"}>
                      {user.status === "active" ? "active" : "paused"}
                    </Badge>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <span className="font-mono text-[11px] text-white">{user.activeRuns}</span>
                    <span className="text-faint"> / {user.totalRuns}</span>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 font-mono text-[11px] text-muted">
                    {user.trades.toLocaleString("en-US")}
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3"><Pnl value={user.pnl} /></td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    {user.derivAccounts ? (
                      <span className="text-[10.5px] text-sky">{user.derivAccounts} linked · {money(user.derivBalance)}</span>
                    ) : (
                      <span className="text-[10.5px] text-faint">Not linked</span>
                    )}
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 text-[10px] text-faint">{dateOnly(user.createdAt)}</td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 text-[10px] text-faint">
                    {user.lastLoginAt ? timeAgo(user.lastLoginAt) : "never"}
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 text-right">
                    <ChevronRight size={14} className="ml-auto text-faint" />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        ) : (
          <div className="p-4"><Empty title="No accounts match" description="Try a different search or filter." /></div>
        )}
      </Card>

      <AnimatePresence>
        {selectedId ? (
          <motion.div
            className="fixed inset-0 z-[60] flex items-end justify-end bg-black/60 backdrop-blur-sm sm:items-stretch"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedId(null)}
          >
            <motion.aside
              className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/10 bg-[#080c09] shadow-2xl sm:h-full sm:max-h-none sm:max-w-[560px] sm:rounded-none sm:border-y-0 sm:border-r-0"
              initial={{ y: 36, x: 0, opacity: 0 }}
              animate={{ y: 0, x: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-mint/20 bg-mint/[0.06] font-mono text-[11px] text-mint">
                    {detail ? initials(detail.name) : <UserRound size={16} />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="truncate text-[16px] font-semibold text-white">{detail?.name ?? "Loading account"}</h2>
                      {detail && detail.role !== "user" ? (
                        <Badge tone="gold">{detail.role === "super_admin" ? "super admin" : "admin"}</Badge>
                      ) : null}
                      {detail ? <Badge tone={detail.status === "active" ? "mint" : "rose"}>{detail.status}</Badge> : null}
                    </div>
                    <p className="mt-0.5 truncate text-[10.5px] text-faint">{detail?.email ?? "Fetching profile…"}</p>
                  </div>
                </div>
                <button onClick={() => setSelectedId(null)} className="rounded-full p-1.5 text-muted hover:bg-white/5 hover:text-white">
                  <X size={17} />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                {detailLoading || !detail ? (
                  <div className="grid place-items-center py-20"><Loader2 size={20} className="animate-spin text-mint" /></div>
                ) : (
                  <div className="space-y-4">
                    {detail.suspendedReason ? (
                      <div className="rounded-xl border border-rose/20 bg-rose/[0.06] p-3 text-[10.5px] text-rose">
                        Paused: {detail.suspendedReason}
                      </div>
                    ) : null}

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {[
                        ["Balance", money(detail.startingBalance)],
                        ["Net P&L", money(detail.pnl, "USD", true)],
                        ["Open trades", String(detail.openTrades)],
                        ["Total trades", String(detail.trades)],
                        ["Sessions", String(detail.sessions)],
                        ["Deriv accounts", String(detail.derivAccounts)],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-xl border border-white/[0.06] bg-black/20 p-2.5">
                          <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">{label}</p>
                          <p className="mt-1 font-mono text-[12px] text-white">{value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {suspended ? (
                        <Button tone="primary" onClick={() => void runAction({ action: "reactivate" })} loading={busy === "reactivate"}>
                          <ShieldCheck size={13} /> Reactivate
                        </Button>
                      ) : (
                        <Button tone="danger" onClick={() => setPanel("suspend")}>
                          <ShieldBan size={13} /> Pause account
                        </Button>
                      )}
                      <Button tone="ghost" onClick={() => setPanel("balance")}>
                        <CircleDollarSign size={13} /> Adjust balance
                      </Button>
                      <Button
                        tone="ghost"
                        onClick={() =>
                          setConfirm({
                            title: "Stop every active bot?",
                            description: "Open positions will be settled first. This is recorded in the audit log.",
                            label: "Stop bots",
                            run: () => runAction({ action: "stop_bots" }),
                          })
                        }
                      >
                        <Bot size={13} /> Stop bots
                      </Button>
                      <Button
                        tone="ghost"
                        onClick={() =>
                          setConfirm({
                            title: "Issue a temporary password?",
                            description: "The current password stops working and all sessions are signed out.",
                            label: "Reset password",
                            run: () => runAction({ action: "reset_password" }),
                          })
                        }
                      >
                        <KeyRound size={13} /> Reset password
                      </Button>
                      <Button tone="ghost" onClick={() => setPanel("notify")}>
                        <Bell size={13} /> Send notification
                      </Button>
                      <Button
                        tone="ghost"
                        onClick={() =>
                          setConfirm({
                            title: "Sign out all sessions?",
                            description: "The member will need to sign in again on every device.",
                            label: "Sign out",
                            run: () => runAction({ action: "revoke_sessions" }),
                          })
                        }
                      >
                        <LogOut size={13} /> Revoke sessions
                      </Button>
                      {detail.role === "super_admin" ? (
                        <Button tone="ghost" disabled>
                          <ShieldCheck size={13} /> Protected owner
                        </Button>
                      ) : (
                        <Button
                          tone="ghost"
                          onClick={() => void runAction({ action: "set_role", role: detail.role === "admin" ? "user" : "admin" })}
                          loading={busy === "set_role"}
                        >
                          <UserRound size={13} /> {detail.role === "admin" ? "Make member" : "Make admin"}
                        </Button>
                      )}
                      <Button
                        tone="danger"
                        onClick={() =>
                          setConfirm({
                            title: "Disconnect Deriv?",
                            description: "This deletes the stored connection, disables linked accounts and stops active bots.",
                            label: "Disconnect",
                            run: () => runAction({ action: "disconnect_deriv" }),
                          })
                        }
                      >
                        <Unplug size={13} /> Disconnect Deriv
                      </Button>
                    </div>

                    {panel === "suspend" ? (
                      <div className="rounded-2xl border border-rose/20 bg-rose/[0.04] p-3">
                        <p className="text-[11px] font-medium text-white">Pause this account</p>
                        <p className="mt-0.5 text-[10px] text-muted">Sessions end and all bots stop immediately.</p>
                        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason shown in the audit log" className="mt-2" />
                        <div className="mt-2 flex gap-2">
                          <Button tone="danger" onClick={() => void runAction({ action: "suspend", reason })} loading={busy === "suspend"} disabled={!reason.trim()}>
                            Pause account
                          </Button>
                          <Button tone="ghost" onClick={() => setPanel(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : null}

                    {panel === "balance" ? (
                      <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
                        <p className="text-[11px] font-medium text-white">Adjust practice starting balance</p>
                        <p className="mt-0.5 text-[10px] text-muted">Use a positive number to credit, negative to debit.</p>
                        <Input value={delta} onChange={(event) => setDelta(event.target.value)} placeholder="e.g. 50 or -25" className="mt-2" inputMode="decimal" />
                        <div className="mt-2 flex gap-2">
                          <Button tone="primary" onClick={() => void runAction({ action: "adjust_balance", delta: Number(delta), reason })} loading={busy === "adjust_balance"} disabled={!Number.isFinite(Number(delta)) || Number(delta) === 0}>
                            Apply adjustment
                          </Button>
                          <Button tone="ghost" onClick={() => setPanel(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : null}

                    {panel === "notify" ? (
                      <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
                        <p className="text-[11px] font-medium text-white">Send an in-app notification</p>
                        <Input value={notifyTitle} onChange={(event) => setNotifyTitle(event.target.value)} placeholder="Title" className="mt-2" />
                        <Input value={notifyBody} onChange={(event) => setNotifyBody(event.target.value)} placeholder="Message" className="mt-2" />
                        <div className="mt-2 flex gap-2">
                          <Button tone="primary" onClick={() => void runAction({ action: "notify", title: notifyTitle, body: notifyBody })} loading={busy === "notify"} disabled={!notifyTitle.trim() || !notifyBody.trim()}>
                            Send
                          </Button>
                          <Button tone="ghost" onClick={() => setPanel(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : null}

                    <DetailBlock title="Risk profile">
                      <div className="grid grid-cols-2 gap-2 text-[10.5px] sm:grid-cols-3">
                        <Info label="Stake" value={`${detail.risk.stakeMode} · ${money(detail.risk.stakeValue)}`} />
                        <Info label="Daily loss cap" value={pct(detail.risk.dailyLossLimitPct, 0)} />
                        <Info label="Max per trade" value={money(detail.risk.maxStakePerTrade)} />
                        <Info label="Concurrency" value={String(detail.risk.maxConcurrentTrades)} />
                        <Info label="Max exposure" value={pct(detail.risk.maxExposurePct, 0)} />
                        <Info label="Min payout" value={`${detail.risk.minPayout.toFixed(2)}×`} />
                      </div>
                    </DetailBlock>

                    <DetailBlock title={`Deriv accounts · ${detail.derivAccountsList.length}`}>
                      {detail.derivAccountsList.length ? (
                        <div className="space-y-1.5">
                          {detail.derivAccountsList.map((account) => (
                            <div key={account.id} className="flex items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-2">
                              <div>
                                <p className="font-mono text-[10.5px] text-white">{account.accountId}</p>
                                <p className="text-[9px] text-faint">{account.accountType} · {account.currency} · {account.status}</p>
                              </div>
                              <div className="text-right">
                                <p className="font-mono text-[10.5px] text-white">{money(account.balance, account.currency)}</p>
                                <p className={cn("text-[9px]", account.enabled ? "text-mint" : "text-faint")}>{account.enabled ? "enabled" : "disabled"}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-[10.5px] text-muted">No Deriv account linked.</p>}
                    </DetailBlock>

                    <DetailBlock title={`Bot runs · ${detail.runs.length}`}>
                      {detail.runs.length ? (
                        <div className="space-y-1.5">
                          {detail.runs.map((run) => (
                            <div key={run.id} className="flex items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-2">
                              <div>
                                <p className="text-[10.5px] text-white">{run.botName} <span className="text-faint">· {run.riskTier}</span></p>
                                <p className="text-[9px] text-faint">{run.status} · {run.executionMode} · {run.trades} trades · {run.openTrades} open</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Pnl value={run.pnl} />
                                {run.status === "running" ? (
                                  <button
                                    onClick={() =>
                                      setConfirm({
                                        title: `Stop ${run.botName}?`,
                                        description: "Open positions settle first. This is recorded in the audit log.",
                                        label: "Stop run",
                                        run: () => stopRun(run.id),
                                      })
                                    }
                                    className="rounded-full border border-rose/25 px-2 py-1 text-[9px] text-rose hover:bg-rose/10"
                                  >
                                    Stop
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-[10.5px] text-muted">No bot runs yet.</p>}
                    </DetailBlock>

                    <DetailBlock title="Recent trades">
                      {detail.recentTrades.length ? (
                        <div className="space-y-1.5">
                          {detail.recentTrades.slice(0, 6).map((trade) => (
                            <div key={trade.id} className="flex items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 last:border-0">
                              <div className="min-w-0">
                                <p className="truncate text-[10.5px] text-white">{trade.marketLabel}</p>
                                <p className="text-[9px] text-faint">{trade.botName} · {trade.environment} · {timeAgo(trade.openedAt)}</p>
                              </div>
                              <Pnl value={trade.pnl} />
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-[10.5px] text-muted">No trades yet.</p>}
                    </DetailBlock>

                    <DetailBlock title="Recent notifications">
                      {detail.notifications.length ? (
                        <div className="space-y-1.5">
                          {detail.notifications.slice(0, 5).map((item) => (
                            <div key={item.id} className="rounded-xl bg-black/20 px-2.5 py-2">
                              <p className="text-[10.5px] text-white">{item.title}</p>
                              <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-muted">{item.body}</p>
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-[10.5px] text-muted">No notifications.</p>}
                    </DetailBlock>

                    <DetailBlock title="Audit trail">
                      {detail.audit.length ? (
                        <div className="space-y-1">
                          {detail.audit.slice(0, 8).map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-2 py-1 text-[9.5px]">
                              <span className="text-muted">{item.action}</span>
                              <span className="text-faint">{dateTime(item.createdAt)}</span>
                            </div>
                          ))}
                        </div>
                      ) : <p className="text-[10.5px] text-muted">No audit entries for this account.</p>}
                    </DetailBlock>
                  </div>
                )}
              </div>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {confirm ? (
          <motion.div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 px-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b0f0d] p-5 shadow-2xl" initial={{ scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }}>
              <p className="text-[15px] font-semibold text-white">{confirm.title}</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{confirm.description}</p>
              <div className="mt-4 flex justify-end gap-2">
                <Button tone="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                <Button
                  tone="danger"
                  onClick={async () => {
                    const action = confirm;
                    setConfirm(null);
                    await action.run();
                  }}
                >
                  {confirm.label}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {tempPassword ? (
          <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 px-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="w-full max-w-sm rounded-2xl border border-mint/20 bg-[#0b0f0d] p-5 shadow-2xl" initial={{ scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }}>
              <p className="text-[15px] font-semibold text-white">Temporary password</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">Share this once over a secure channel. It will not be shown again.</p>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-mint/20 bg-mint/[0.06] px-3 py-2.5">
                <code className="flex-1 font-mono text-[14px] text-mint">{tempPassword}</code>
                <button
                  className="text-mint hover:text-white"
                  onClick={() => void navigator.clipboard.writeText(tempPassword)}
                  aria-label="Copy temporary password"
                >
                  <Copy size={15} />
                </button>
              </div>
              <div className="mt-4 flex justify-end">
                <Button tone="primary" onClick={() => setTempPassword("")}><Check size={13} /> Done</Button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function DetailBlock({ title, children }: { title: string; children: import("react").ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">{title}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[8.5px] uppercase tracking-[0.1em] text-faint">{label}</p>
      <p className="mt-0.5 font-mono text-[10.5px] text-white">{value}</p>
    </div>
  );
}
