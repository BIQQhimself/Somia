"use client";

import { useState } from "react";
import { Bot, Pause, Play, Sparkles } from "lucide-react";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { useToast } from "@/components/ui/Toast";
import type { AdminOverview } from "@/lib/admin-types";
import { BOTS } from "@/lib/bots";
import { cn, money } from "@/lib/utils";
import { Badge, Button, Card, Empty, Pnl, SectionHead } from "./AdminUI";
import { adminFetch, errorText } from "./client";

const CAP_LABELS: Record<string, string> = {
  minStake: "Min stake",
  maxStakePerTrade: "Max stake / trade",
  maxStakePct: "Max stake %",
  maxConcurrentTrades: "Max concurrent",
  maxExposurePct: "Max exposure %",
  maxDailyLossPct: "Max daily loss %",
  maxSyntheticExposurePct: "Max synthetic %",
  maxCorrelatedTrades: "Max correlated",
  minPayout: "Min payout",
  minWinRate: "Min win rate",
};

function formatCap(name: string, value: number) {
  if (name.endsWith("Pct") || name === "minWinRate") return `${(value * 100).toFixed(1)}%`;
  if (name === "minPayout") return `${value.toFixed(2)}×`;
  return String(value);
}

export function AdminBots({ overview, onChanged }: { overview: AdminOverview; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState("");

  async function toggle(slug: string, enabled: boolean) {
    setBusy(slug);
    try {
      await adminFetch("/api/admin/kill-switch", {
        method: "POST",
        body: JSON.stringify({
          scope: "bot",
          key: slug,
          enabled,
          reason: enabled ? "Paused from admin console" : "Resumed from admin console",
        }),
      });
      toast.success(enabled ? "Bot paused platform-wide" : "Bot resumed", "Existing runs will re-check the switch on the next step.");
      onChanged();
    } catch (error) {
      toast.error("Could not update bot", errorText(error));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionHead
          eyebrow="The roster"
          title="Bot performance"
          description="Five specialists share one engine. Pause a bot globally without touching individual accounts."
          action={<Badge tone="mint"><Sparkles size={10} /> {BOTS.length} live profiles</Badge>}
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {overview.bots.map((performance) => {
            const bot = BOTS.find((item) => item.slug === performance.slug);
            if (!bot) return null;
            const killed = overview.engine.killSwitches.some(
              (item) => item.scope === "bot" && item.key === bot.slug && Boolean(item.enabled)
            );
            return (
              <div key={bot.slug} className={cn("rounded-2xl border p-3 transition", killed ? "border-rose/25 bg-rose/[0.035]" : "border-white/[0.07] bg-black/20")}>
                <div className="flex items-start justify-between gap-2">
                  <BotGlyph bot={bot} size={42} />
                  <Badge tone={killed ? "rose" : performance.activeRuns ? "mint" : "neutral"}>
                    {killed ? "paused" : performance.activeRuns ? `${performance.activeRuns} live` : "idle"}
                  </Badge>
                </div>
                <p className="mt-3 text-[13px] font-semibold text-white">{bot.name}</p>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted">{bot.strategy} · {bot.risk}</p>
                <div className="mt-3 grid grid-cols-2 gap-1.5 text-[9.5px]">
                  <div className="rounded-lg bg-white/[0.03] p-1.5">
                    <p className="text-faint">Win</p>
                    <p className="mt-0.5 font-mono text-[11px] text-white">{(performance.winRate * 100).toFixed(1)}%</p>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-1.5">
                    <p className="text-faint">P&L</p>
                    <p className="mt-0.5 font-mono text-[11px]"><Pnl value={performance.pnl} /></p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between text-[9px] text-faint">
                  <span>{performance.trades} trades</span>
                  <span>{money(performance.turnover)} volume</span>
                </div>
                <Button
                  tone={killed ? "ghost" : "danger"}
                  className="mt-3 h-7 w-full text-[9.5px]"
                  onClick={() => void toggle(bot.slug, !killed)}
                  loading={busy === bot.slug}
                >
                  {killed ? <Play size={11} /> : <Pause size={11} />} {killed ? "Resume bot" : "Pause platform-wide"}
                </Button>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <SectionHead eyebrow="Catalog notes" title="How the five specialists differ" />
          <div className="mt-3 space-y-2">
            {BOTS.map((bot) => (
              <div key={bot.slug} className="flex items-start gap-2.5 rounded-xl border border-white/[0.055] bg-black/15 p-2.5">
                <BotGlyph bot={bot} size={32} />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-white">{bot.name} <span className="font-normal text-faint">· {bot.tagline}</span></p>
                  <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-relaxed text-muted">{bot.description}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHead eyebrow="Risk posture" title="Platform guardrails" description="These are hard server limits; client input cannot raise them." />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {Object.entries(overview.engine.caps).map(([name, value]) => (
              <div key={name} className="rounded-xl bg-black/20 p-2.5">
                <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">{CAP_LABELS[name] ?? name}</p>
                <p className="mt-1 font-mono text-[12px] text-white">{formatCap(name, value)}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-gold/20 bg-gold/[0.05] p-2.5 text-[10px] text-gold">
            <Bot size={13} /> Real execution remains locked until the measured demo gate passes.
          </div>
        </Card>
      </div>

      {!overview.bots.length ? <Card><Empty title="No bot performance yet" /></Card> : null}
    </div>
  );
}
