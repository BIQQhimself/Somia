"use client";

import { useCallback, useEffect, useState } from "react";
import { BOTS } from "@/lib/bots";
import { MARKET_CATALOG } from "@/lib/engine-v2/markets";

type Overview = {
  generatedAt: number;
  caps: Record<string, number>;
  activeParameters: { id: string; version: number; parameters: Record<string, number> };
  parameterSets: Array<{ id: string; version: number; status: string; parameters: Record<string, number> }>;
  proposals: Array<{
    id: string;
    baseVersion: number;
    parameters: Record<string, number>;
    evidence: Record<string, unknown>;
    status: string;
    createdAt: number;
  }>;
  analytics: {
    practice: Array<{
      comboKey: string;
      trades: number;
      winRate: number;
      expectancy: number;
      expectancyLowerBound: number;
      profitFactor: number;
      controlTrades: number;
      controlPValue: number;
      outOfSamplePassed: boolean;
      gate: { eligible: boolean; reasons: string[] };
    }>;
    demo: Overview["analytics"]["practice"];
  };
  controlSummary: { trades: number; wins: number };
  validation: Array<{ comboKey: string; outOfSamplePassed: boolean; updatedAt: number }>;
  killSwitches: Array<{ scope: string; key: string; enabled: number; reason: string }>;
  audit: Array<{ id: string; actor: string; action: string; target: string; createdAt: number; meta: unknown }>;
  health: Record<string, number | string | boolean>;
};

const card = "rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4";
const label = "text-[10px] font-semibold uppercase tracking-[0.14em] text-faint";
const button = "rounded-full border border-white/10 px-3 py-1.5 text-[11px] text-white hover:border-mint/40 hover:text-mint disabled:opacity-40";

function num(value: unknown) {
  return typeof value === "number" ? value.toFixed(4) : "—";
}

export function AdminPanel({ adminEmail }: { adminEmail: string }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [scope, setScope] = useState("global");
  const [key, setKey] = useState("all");
  const [reason, setReason] = useState("");
  const [botSlug, setBotSlug] = useState("aurora");
  const [symbol, setSymbol] = useState("R_100");
  const [contract, setContract] = useState("CALL");
  const [duration, setDuration] = useState(42);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/overview", { cache: "no-store" });
    if (!response.ok) {
      setError("Admin overview could not be loaded.");
      return;
    }
    setData((await response.json()) as Overview);
    setError("");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (url: string, body: Record<string, unknown>) => {
    setBusy(url);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Request failed");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed");
    } finally {
      setBusy("");
    }
  };

  if (!data) {
    return <p className="mx-auto max-w-6xl py-16 text-sm text-muted">{error || "Loading engine controls…"}</p>;
  }

  const gates = data.analytics.demo.length ? data.analytics.demo : data.analytics.practice;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mint">Somnia engine v2</p>
          <h1 className="mt-1 text-2xl font-semibold">Admin control room</h1>
          <p className="mt-1 text-xs text-muted">Signed in as {adminEmail}. Tokens and secrets are never displayed.</p>
        </div>
        <button className={button} onClick={() => void load()} disabled={Boolean(busy)}>Refresh</button>
      </header>

      {error ? <p className="rounded-xl border border-gold/25 bg-gold/[0.06] p-3 text-xs text-gold">{error}</p> : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Feed", String(data.health.feedSource)],
          ["Deriv socket", data.health.derivConnected ? "connected" : "offline"],
          ["Active runs", String(data.health.activeRuns)],
          ["Open live trades", String(data.health.openLiveTrades)],
          ["Demo closed trades", String(data.health.demoClosedTrades)],
          ["Practice closed trades", String(data.health.practiceClosedTrades)],
          ["Control trades", String(data.health.controlTrades)],
          ["Parameter version", String(data.health.activeParameterVersion)],
        ].map(([name, value]) => (
          <div key={name} className={card}>
            <p className={label}>{name}</p>
            <p className="mt-1 text-lg font-semibold text-white">{value}</p>
          </div>
        ))}
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className={label}>Hard server caps</p>
            <p className="mt-1 text-sm text-muted">Client values cannot raise these.</p>
          </div>
          <p className="text-xs text-white">v{data.activeParameters.version} · {JSON.stringify(data.activeParameters.parameters)}</p>
        </div>
        <div className="mt-3 grid gap-2 text-[11px] text-muted sm:grid-cols-4">
          {Object.entries(data.caps).map(([name, value]) => (
            <div key={name} className="rounded-xl bg-black/20 p-2.5">
              <p className="text-faint">{name}</p>
              <p className="mt-0.5 font-semibold text-white">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <p className={label}>Combo gate status · demo evidence first</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[11px]">
            <thead className="text-faint">
              <tr><th className="py-1">Combo</th><th>Trades</th><th>Win</th><th>Exp</th><th>95% LB</th><th>PF</th><th>Control p</th><th>OOS</th><th>Gate</th></tr>
            </thead>
            <tbody>
              {gates.slice(0, 30).map((row) => (
                <tr key={row.comboKey} className="border-t border-white/[0.05]">
                  <td className="py-2 pr-3 text-white">{row.comboKey}</td>
                  <td>{row.trades}</td><td>{(row.winRate * 100).toFixed(1)}%</td>
                  <td>{num(row.expectancy)}</td><td>{num(row.expectancyLowerBound)}</td>
                  <td>{row.profitFactor}</td><td>{row.controlPValue}</td>
                  <td>{row.outOfSamplePassed ? "yes" : "no"}</td>
                  <td className={row.gate.eligible ? "text-mint" : "text-gold"}>
                    {row.gate.eligible ? "eligible" : row.gate.reasons[0]}
                  </td>
                </tr>
              ))}
              {!gates.length ? <tr><td colSpan={9} className="py-4 text-muted">No closed combo evidence yet. Real trading stays locked.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <p className={label}>Pending parameter proposals</p>
          <div className="mt-3 space-y-2">
            {data.proposals.filter((item) => item.status === "pending").map((proposal) => (
              <div key={proposal.id} className="rounded-xl border border-white/[0.06] p-3 text-[11px]">
                <p className="text-white">{proposal.id} · base v{proposal.baseVersion}</p>
                <p className="mt-1 text-muted">{JSON.stringify(proposal.parameters)}</p>
                <p className="mt-1 text-faint">{JSON.stringify(proposal.evidence)}</p>
                <div className="mt-2 flex gap-2">
                  <button className={button} disabled={Boolean(busy)} onClick={() => void act(`/api/admin/proposals/${proposal.id}`, { status: "approved" })}>Approve</button>
                  <button className={button} disabled={Boolean(busy)} onClick={() => void act(`/api/admin/proposals/${proposal.id}`, { status: "rejected" })}>Reject</button>
                </div>
              </div>
            ))}
            {!data.proposals.some((item) => item.status === "pending") ? <p className="text-xs text-muted">No pending proposals. Tuning never activates itself.</p> : null}
          </div>
          <p className={`${label} mt-5`}>Parameter sets</p>
          <div className="mt-2 space-y-1.5">
            {data.parameterSets.map((set) => (
              <div key={set.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2.5 py-2 text-[11px]">
                <span className={set.status === "active" ? "text-mint" : "text-muted"}>v{set.version} · {set.status}</span>
                {set.status !== "active" ? <button className={button} disabled={Boolean(busy)} onClick={() => void act("/api/admin/rollback", { id: set.id })}>Rollback</button> : null}
              </div>
            ))}
          </div>
        </div>

        <div className={card}>
          <p className={label}>Kill switches</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <select value={scope} onChange={(event) => setScope(event.target.value)} className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white">
              <option value="global">global</option><option value="bot">bot</option><option value="user">user</option>
            </select>
            <input value={key} onChange={(event) => setKey(event.target.value)} placeholder="key (all / aurora / user id)" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white" />
            <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="reason" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white" />
            <button className={button} disabled={Boolean(busy)} onClick={() => void act("/api/admin/kill-switch", { scope, key, enabled: true, reason })}>Enable</button>
            <button className={button} disabled={Boolean(busy)} onClick={() => void act("/api/admin/kill-switch", { scope, key, enabled: false, reason })}>Disable</button>
          </div>
          <div className="mt-3 space-y-1.5 text-[11px]">
            {data.killSwitches.map((item) => (
              <div key={`${item.scope}:${item.key}`} className="flex justify-between rounded-lg bg-black/20 px-2.5 py-2">
                <span className={item.enabled ? "text-gold" : "text-muted"}>{item.scope}:{item.key} · {item.enabled ? "ON" : "off"}</span>
                <span className="text-faint">{item.reason}</span>
              </div>
            ))}
            {!data.killSwitches.length ? <p className="text-muted">No kill switch has been set.</p> : null}
          </div>
        </div>
      </section>

      <section className={card}>
        <p className={label}>Walk-forward validation</p>
        <p className="mt-1 text-[11px] text-muted">Runs on the server feed. Never validates on the same window it tunes on. Multipliers remain unverified and are not offered live.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <select value={botSlug} onChange={(event) => setBotSlug(event.target.value)} className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white">
            {BOTS.map((bot) => <option key={bot.slug} value={bot.slug}>{bot.name}</option>)}
          </select>
          <select value={symbol} onChange={(event) => setSymbol(event.target.value)} className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white">
            {MARKET_CATALOG.map((market) => <option key={market.symbol} value={market.symbol}>{market.label}</option>)}
          </select>
          <select value={contract} onChange={(event) => setContract(event.target.value)} className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white">
            <option value="CALL">CALL</option><option value="PUT">PUT</option><option value="DIGITEVEN">DIGITEVEN</option><option value="DIGITODD">DIGITODD</option>
          </select>
          <input type="number" min={1} max={300} value={duration} onChange={(event) => setDuration(Number(event.target.value))} className="w-20 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-white" />
          <button className={button} disabled={Boolean(busy)} onClick={() => void act("/api/admin/backtest", { botSlug, symbol, contractType: contract, durationSec: duration })}>Run validation</button>
        </div>
        <div className="mt-3 text-[11px] text-muted">
          {data.validation.slice(0, 8).map((item) => (
            <p key={item.comboKey}>{item.comboKey} · {item.outOfSamplePassed ? "OOS passed" : "OOS failed"}</p>
          ))}
          {!data.validation.length ? <p>No validation runs stored yet.</p> : null}
        </div>
      </section>

      <section className={card}>
        <p className={label}>Append-only audit log</p>
        <div className="mt-3 space-y-1.5 text-[11px]">
          {data.audit.slice(0, 30).map((item) => (
            <div key={item.id} className="flex flex-wrap justify-between gap-2 border-b border-white/[0.04] py-1.5">
              <span className="text-white">{item.action} · {item.target}</span>
              <span className="text-faint">{item.actor} · {new Date(item.createdAt).toLocaleString()}</span>
            </div>
          ))}
          {!data.audit.length ? <p className="text-muted">Audit log is empty.</p> : null}
        </div>
      </section>
    </div>
  );
}
