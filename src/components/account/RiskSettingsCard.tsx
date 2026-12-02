"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { useToast } from "@/components/ui/Toast";
import type { DashboardData } from "@/lib/types";

type Settings = DashboardData["profile"]["riskSettings"];

export function RiskSettingsCard() {
  const { data, refresh } = useAppData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const settings = data?.profile.riskSettings;
  const [form, setForm] = useState<Settings | null>(settings ?? null);

  if (!settings) return null;
  const value = form ?? settings;

  const save = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/risk-settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(value),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Could not save risk controls");
      }
      await refresh();
      toast.success("Risk controls saved", "Server caps still apply on every order.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save risk controls");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck size={16} className="text-mint" />
        <p className="text-[13px] font-semibold text-white">Risk controls</p>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">
        Your stake and daily stop. Hard caps cannot be raised from this screen.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-[11px] text-muted">
          Stake mode
          <select
            value={value.stakeMode}
            onChange={(event) => setForm({ ...value, stakeMode: event.target.value as "fixed" | "percent" })}
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
          >
            <option value="fixed">Fixed amount</option>
            <option value="percent">% of balance</option>
          </select>
        </label>
        <label className="text-[11px] text-muted">
          {value.stakeMode === "percent" ? "Percent per trade (0.1%–5%)" : "Amount per trade ($0.35–$50)"}
          <input
            type="number"
            step={value.stakeMode === "percent" ? 0.1 : 0.01}
            value={value.stakeMode === "percent" ? value.stakeValue * 100 : value.stakeValue}
            onChange={(event) =>
              setForm({
                ...value,
                stakeValue: value.stakeMode === "percent" ? Number(event.target.value) / 100 : Number(event.target.value),
              })
            }
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
          />
        </label>
        <label className="text-[11px] text-muted">
          Daily loss limit (% of balance, max 17%)
          <input
            type="number"
            min={1}
            max={17}
            step={0.5}
            value={Math.round(value.dailyLossLimitPct * 1000) / 10}
            onChange={(event) => setForm({ ...value, dailyLossLimitPct: Number(event.target.value) / 100 })}
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
          />
        </label>
        <label className="text-[11px] text-muted">
          Max concurrent trades (1–5)
          <input
            type="number"
            min={1}
            max={5}
            value={value.maxConcurrentTrades}
            onChange={(event) => setForm({ ...value, maxConcurrentTrades: Number(event.target.value) })}
            className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
          />
        </label>
      </div>
      <button className="btn btn-primary mt-4 h-9 px-4 text-[12px]" disabled={busy} onClick={() => void save()}>
        {busy ? "Saving…" : "Save risk controls"}
      </button>
    </section>
  );
}
