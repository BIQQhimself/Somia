"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Clock, Gauge, Loader2, Share2, ShieldCheck, Target, Timer } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { useToast } from "@/components/ui/Toast";
import { getBot } from "@/lib/bots";
import type { TradeDTO } from "@/lib/types";
import { cn, environmentLabel, money } from "@/lib/utils";

function timeOf(ms: number | null | undefined) {
  if (!ms) return "—";
  return new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function durationLabel(trade: TradeDTO) {
  if (trade.durationSec) return `${trade.durationSec}s`;
  if (trade.closedAt) return `${Math.max(1, Math.round((trade.closedAt - trade.openedAt) / 1000))}s`;
  return "—";
}

export function TradeDetailSheet({
  trade,
  currency = "USD",
  onClose,
}: {
  trade: TradeDTO | null;
  currency?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const bot = trade ? getBot(trade.botSlug) : undefined;
  const open = Boolean(trade && trade.outcome === null);
  const win = trade?.outcome === "win";
  const expected = trade?.expectedWinProb != null ? Math.round(trade.expectedWinProb * 1000) / 10 : null;
  const quality = trade?.signalQuality ?? 0;
  const potential = trade && trade.expectedPayout ? trade.stake * (trade.expectedPayout - 1) : 0;
  const canShare = Boolean(trade?.closedAt && trade?.outcome && trade?.exitPrice != null);

  async function shareTrade() {
    if (!trade || !canShare) return;
    setSharing(true);
    try {
      const response = await fetch(`/api/trades/${encodeURIComponent(trade.id)}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await response.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.message || "Could not create a share link.");
      }

      const text =
        trade.outcome === "win"
          ? `${trade.botName} turned ${money(trade.stake, currency)} into ${money(trade.pnl, currency, true)} on ${trade.marketLabel ?? trade.symbol}. See the candle replay on Somnia.`
          : `${trade.botName} closed a ${trade.marketLabel ?? trade.symbol} trade. See the candle replay on Somnia.`;

      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: "Somnia trade result", text, url: data.url });
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
        }
      }

      try {
        await navigator.clipboard.writeText(data.url);
        toast.success("Share link copied", "Paste it into WhatsApp, X, or anywhere.");
      } catch {
        window.prompt("Copy this share link", data.url);
      }
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "AbortError") {
        toast.error("Could not share this trade", error instanceof Error ? error.message : undefined);
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <Sheet
      open={Boolean(trade)}
      onClose={onClose}
      title={trade ? `${trade.botName} trade` : "Trade"}
      description={trade ? `${trade.marketLabel ?? trade.symbol} · ${trade.contractType ?? trade.direction}` : undefined}
      footer={
        trade ? (
          <div className="flex items-center gap-2.5">
            {canShare ? (
              <button
                type="button"
                onClick={shareTrade}
                disabled={sharing}
                className="btn btn-ghost h-11 flex-1 text-[12.5px]"
              >
                {sharing ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
                Share
              </button>
            ) : null}
            {bot ? (
              <Link
                href={`/app/bots/${bot.slug}`}
                className="btn btn-ghost h-11 flex-1 text-[12.5px]"
                onClick={onClose}
              >
                Open {bot.name}
              </Link>
            ) : null}
            <button onClick={onClose} className="btn btn-primary h-11 flex-1 text-[12.5px]">
              Done
            </button>
          </div>
        ) : null
      }
    >
      {trade ? (
        <div className="space-y-5">
          <div
            className={cn(
              "relative overflow-hidden rounded-2xl border p-4",
              win
                ? "border-mint/25 bg-mint/[0.06]"
                : open
                  ? "border-gold/25 bg-gold/[0.06]"
                  : "border-rose/25 bg-rose/[0.06]"
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                {bot ? <BotGlyph bot={bot} size={44} emotion={open ? "open" : win ? "won" : "lost"} active={open} /> : null}
                <div>
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                    {open ? <Clock size={12} /> : win ? <ArrowUpRight size={12} className="text-mint" /> : <ArrowDownRight size={12} className="text-rose" />}
                    {open ? "Open contract" : win ? "Won" : "Lost"}
                  </p>
                  <p
                    className={cn(
                      "num mt-1 text-[30px] font-semibold leading-none",
                      win ? "text-mint" : open ? "text-gold" : "text-rose"
                    )}
                  >
                    {open ? money(trade.stake, currency) : money(trade.pnl, currency, true)}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted">
                {environmentLabel(trade.environment, trade.broker)}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Stake</p>
                <p className="num mt-1 text-[12px] text-white">{money(trade.stake, currency)}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Potential</p>
                <p className="num mt-1 text-[12px] text-mint">{money(potential, currency)}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Duration</p>
                <p className="num mt-1 text-[12px] text-white">{durationLabel(trade)}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {[
              ["Market", trade.marketLabel ?? trade.symbol],
              ["Contract", trade.contractType ?? "—"],
              ["Direction", trade.direction],
              ["Entry", trade.entryPrice.toFixed(4)],
              ["Exit", trade.exitPrice != null ? trade.exitPrice.toFixed(4) : "open"],
              ["Opened", timeOf(trade.openedAt)],
              ["Closed", timeOf(trade.closedAt)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">{label}</p>
                <p className="num mt-1 truncate text-[12px] font-medium text-white">{value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-white">
                <Gauge size={13} className="text-mint" /> Signal quality
              </p>
              <span className="num text-[12px] font-semibold text-mint">{quality}/100</span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-mint/60 to-mint"
                style={{ width: `${Math.max(0, Math.min(100, quality))}%` }}
              />
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Model win chance</p>
                <p className="num mt-1 text-[12px] text-white">{expected != null ? `${expected}%` : "—"}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Payout</p>
                <p className="num mt-1 text-[12px] text-white">
                  {trade.expectedPayout != null ? `${trade.expectedPayout.toFixed(2)}×` : "—"}
                </p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Expected EV</p>
                <p className={cn("num mt-1 text-[12px]", (trade.expectedEv ?? 0) >= 0 ? "text-mint" : "text-rose")}>
                  {trade.expectedEv != null ? `${(trade.expectedEv * 100).toFixed(1)}%` : "—"}
                </p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Actual EV</p>
                <p className={cn("num mt-1 text-[12px]", (trade.actualEv ?? 0) >= 0 ? "text-mint" : "text-rose")}>
                  {trade.actualEv != null ? `${(trade.actualEv * 100).toFixed(1)}%` : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.025]">
            <div className="flex gap-3 p-3.5">
              <Target size={14} className="mt-0.5 shrink-0 text-mint" />
              <p className="text-[11.5px] leading-relaxed text-muted">
                {trade.entryReason ?? "Selected by the bot's specialist filter."}
              </p>
            </div>
            <div className="flex gap-3 p-3.5">
              <Timer size={14} className="mt-0.5 shrink-0 text-mint" />
              <p className="text-[11.5px] leading-relaxed text-muted">
                {trade.exitReason ?? (open ? `Closes in ${Math.max(0, Math.round((trade.closesAt - Date.now()) / 1000))}s.` : "Settled at expiry.")}
              </p>
            </div>
          </div>

          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-faint">
            <ShieldCheck size={12} className="mt-0.5 shrink-0" />
            {trade.environment === "practice"
              ? "Simulated trade. Not live performance."
              : trade.environment === "demo"
                ? "Deriv demo. No real money."
                : "Real Deriv contract. Past results do not predict future returns."}
          </p>
        </div>
      ) : null}
    </Sheet>
  );
}
