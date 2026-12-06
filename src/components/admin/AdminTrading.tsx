"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import type { AdminRunSummary, AdminTradeSummary } from "@/lib/admin-types";
import { cn, money, timeAgo } from "@/lib/utils";
import { Badge, Button, Card, Empty, Input, Pnl, SectionHead, Select, TableShell, Th, dateTime } from "./AdminUI";
import { adminFetch, errorText } from "./client";

type View = "runs" | "trades";

export function AdminTrading({ onChanged }: { onChanged: () => void }) {
  const toast = useToast();
  const [view, setView] = useState<View>("runs");
  const [runs, setRuns] = useState<AdminRunSummary[]>([]);
  const [trades, setTrades] = useState<AdminTradeSummary[]>([]);
  const [query, setQuery] = useState("");
  const [runStatus, setRunStatus] = useState("all");
  const [environment, setEnvironment] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const [tradeState, setTradeState] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const loadRuns = useCallback(async () => {
    const params = new URLSearchParams({ limit: "200" });
    if (query.trim()) params.set("query", query.trim());
    if (runStatus !== "all") params.set("status", runStatus);
    const data = await adminFetch<{ runs: AdminRunSummary[] }>(`/api/admin/runs?${params}`);
    setRuns(data.runs);
  }, [query, runStatus]);

  const loadTrades = useCallback(async () => {
    const params = new URLSearchParams({ limit: "250" });
    if (query.trim()) params.set("query", query.trim());
    if (environment !== "all") params.set("environment", environment);
    if (outcome !== "all") params.set("outcome", outcome);
    if (tradeState !== "all") params.set("state", tradeState);
    const data = await adminFetch<{ trades: AdminTradeSummary[] }>(`/api/admin/trades?${params}`);
    setTrades(data.trades);
  }, [environment, outcome, query, tradeState]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await (view === "runs" ? loadRuns() : loadTrades());
    } catch (error) {
      toast.error("Could not load trading desk", errorText(error));
    } finally {
      setLoading(false);
    }
  }, [loadRuns, loadTrades, toast, view]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 220);
    return () => clearTimeout(timer);
  }, [load]);

  async function runAction(runId: string, action: "stop" | "settle") {
    setBusy(`${runId}:${action}`);
    try {
      await adminFetch(`/api/admin/runs/${runId}`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      toast.success(action === "stop" ? "Run stopped" : "Position settled", "The action was added to the audit log.");
      await load();
      onChanged();
    } catch (error) {
      toast.error("Action failed", errorText(error));
    } finally {
      setBusy("");
    }
  }

  const activeRuns = runs.filter((run) => run.status === "running").length;
  const openTrades = runs.reduce((sum, run) => sum + run.openTrades, 0);
  const liveContracts = trades.filter((trade) => trade.state === "open" && trade.environment === "real").length;
  const volume = trades.reduce((sum, trade) => sum + trade.stake, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Active runs", String(activeRuns), "Bots currently stepping", "mint"],
          ["Open trades", String(openTrades), "Positions awaiting expiry", "sky"],
          ["Live contracts", String(liveContracts), "Real-money Deriv exposure", "rose"],
          ["Loaded volume", money(volume), "Stake in this view", "violet"],
        ].map(([label, value, detail, tone]) => (
          <Card key={label} className="p-3.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">{label}</p>
            <p className={cn("mt-2 font-mono text-[21px]", tone === "mint" ? "text-mint" : tone === "rose" ? "text-rose" : tone === "sky" ? "text-sky" : "text-violet")}>{value}</p>
            <p className="mt-1 text-[10px] text-muted">{detail}</p>
          </Card>
        ))}
      </div>

      <Card>
        <SectionHead
          eyebrow="Exchange desk"
          title="Runs & positions"
          description="Inspect every bot run and trade. Stop a run or force-settle an open position when support needs to intervene."
          action={
            <div className="flex gap-1 rounded-full border border-white/10 p-1">
              {(["runs", "trades"] as View[]).map((item) => (
                <button
                  key={item}
                  onClick={() => setView(item)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[10px] font-semibold capitalize transition",
                    view === item ? "bg-mint text-[#10140b]" : "text-muted hover:text-white"
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          }
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search user, bot, market or id" className="pl-9" />
          </div>
          {view === "runs" ? (
            <Select value={runStatus} onChange={(event) => setRunStatus(event.target.value)}>
              <option value="all">All runs</option>
              <option value="running">Running</option>
              <option value="stopped">Stopped</option>
            </Select>
          ) : (
            <>
              <Select value={environment} onChange={(event) => setEnvironment(event.target.value)}>
                <option value="all">All sources</option>
                <option value="practice">Practice</option>
                <option value="demo">Deriv demo</option>
                <option value="real">Deriv real</option>
              </Select>
              <Select value={outcome} onChange={(event) => setOutcome(event.target.value)}>
                <option value="all">All outcomes</option>
                <option value="win">Wins</option>
                <option value="loss">Losses</option>
              </Select>
              <Select value={tradeState} onChange={(event) => setTradeState(event.target.value)}>
                <option value="all">Open & closed</option>
                <option value="open">Open only</option>
                <option value="closed">Closed only</option>
              </Select>
            </>
          )}
          <Button tone="ghost" onClick={() => void load()} loading={loading}><RefreshCw size={12} /> Refresh</Button>
        </div>
      </Card>

      <Card className="p-0">
        {loading ? (
          <div className="grid place-items-center py-20"><Loader2 size={20} className="animate-spin text-mint" /></div>
        ) : view === "runs" ? (
          runs.length ? (
            <TableShell minWidth={1120}>
              <thead>
                <tr>
                  <Th>Run</Th>
                  <Th>Account</Th>
                  <Th>Status</Th>
                  <Th>Mode</Th>
                  <Th>Trades</Th>
                  <Th>Open</Th>
                  <Th>P&L</Th>
                  <Th>Started</Th>
                  <Th>Action</Th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="transition hover:bg-white/[0.025]">
                    <td className="border-b border-white/[0.045] py-3 pr-3">
                      <p className="font-medium text-white">{run.botName}</p>
                      <p className="mt-0.5 font-mono text-[9px] text-faint">{run.riskTier} · {run.id.slice(0, 14)}</p>
                    </td>
                    <td className="border-b border-white/[0.045] py-3 pr-3">
                      <p className="text-white">{run.userName}</p>
                      <p className="mt-0.5 text-[9.5px] text-faint">{run.userEmail}</p>
                    </td>
                    <td className="border-b border-white/[0.045] py-3 pr-3">
                      <Badge tone={run.status === "running" ? "mint" : "neutral"}>{run.status}</Badge>
                    </td>
                    <td className="border-b border-white/[0.045] py-3 pr-3">
                      <Badge tone={run.executionMode === "deriv" ? "sky" : "neutral"}>{run.executionMode}</Badge>
                    </td>
                    <td className="border-b border-white/[0.045] py-3 pr-3 font-mono text-muted">{run.trades}</td>
                    <td className="border-b border-white/[0.045] py-3 pr-3 font-mono text-white">{run.openTrades}</td>
                    <td className="border-b border-white/[0.045] py-3 pr-3"><Pnl value={run.pnl} /></td>
                    <td className="border-b border-white/[0.045] py-3 pr-3 text-[10px] text-faint">{timeAgo(run.startedAt)}</td>
                    <td className="border-b border-white/[0.045] py-3 pr-3">
                      <div className="flex gap-1.5">
                        {run.status === "running" ? (
                          <Button tone="danger" onClick={() => void runAction(run.id, "stop")} loading={busy === `${run.id}:stop`} className="h-7 px-2.5 text-[9.5px]">
                            Stop
                          </Button>
                        ) : null}
                        {run.openTrades > 0 ? (
                          <Button tone="ghost" onClick={() => void runAction(run.id, "settle")} loading={busy === `${run.id}:settle`} className="h-7 px-2.5 text-[9.5px]">
                            Settle
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          ) : <div className="p-4"><Empty title="No runs match" description="Try another search or status." /></div>
        ) : trades.length ? (
          <TableShell minWidth={1160}>
            <thead>
              <tr>
                <Th>Market</Th>
                <Th>Account</Th>
                <Th>Bot</Th>
                <Th>Side</Th>
                <Th>Stake</Th>
                <Th>Entry</Th>
                <Th>Exit</Th>
                <Th>P&L</Th>
                <Th>Source</Th>
                <Th>State</Th>
                <Th>Opened</Th>
              </tr>
            </thead>
            <tbody>
              {trades.map((trade) => (
                <tr key={trade.id} className="transition hover:bg-white/[0.025]">
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <p className="font-medium text-white">{trade.marketLabel}</p>
                    <p className="mt-0.5 font-mono text-[9px] text-faint">{trade.contractType ?? trade.direction}</p>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <p className="text-white">{trade.userName}</p>
                    <p className="mt-0.5 text-[9.5px] text-faint">{trade.userEmail}</p>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 text-muted">{trade.botName}</td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <Badge tone={trade.direction === "UP" || trade.direction === "CALL" ? "mint" : "rose"}>{trade.direction}</Badge>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 font-mono text-muted">{money(trade.stake)}</td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 font-mono text-muted">{trade.entryPrice}</td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 font-mono text-muted">{trade.exitPrice ?? "—"}</td>
                  <td className="border-b border-white/[0.045] py-3 pr-3"><Pnl value={trade.pnl} /></td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <Badge tone={trade.environment === "real" ? "rose" : trade.environment === "demo" ? "sky" : "neutral"}>{trade.environment}</Badge>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3">
                    <Badge tone={trade.state === "open" ? "gold" : trade.outcome === "win" ? "mint" : "rose"}>{trade.state}</Badge>
                  </td>
                  <td className="border-b border-white/[0.045] py-3 pr-3 text-[10px] text-faint">{dateTime(trade.openedAt)}</td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        ) : <div className="p-4"><Empty title="No trades match" description="Try another search or filter." /></div>}
      </Card>

      <div className="flex items-center gap-2 px-1 text-[10px] text-faint">
        <ShieldAlert size={11} className="text-gold" />
        Stop settles open positions first. Live Deriv closes depend on the broker response.
      </div>
    </div>
  );
}
