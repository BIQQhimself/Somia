"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  Clock,
  Pause,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { PortfolioChart } from "@/components/charts/PortfolioChart";
import { TradeDetailSheet } from "@/components/trades/TradeDetailSheet";
import { Sheet } from "@/components/ui/Sheet";
import { RiskBadge, GuardPill, FloorPill } from "@/components/ui/Pills";
import { useToast } from "@/components/ui/Toast";
import { getBot } from "@/lib/bots";
import { emotionForRun } from "@/lib/emotion";
import type { RunDTO, TradeDTO } from "@/lib/types";
import { cn, money, timeAgo } from "@/lib/utils";

const LiveChart = dynamic(() => import("@/components/charts/LiveChart"), {
  ssr: false,
  loading: () => <div className="mt-3 h-[260px] animate-pulse rounded-2xl bg-white/[0.03]" />,
});

export default function BotDetailPage() {
  const params = useParams<{ slug: string }>();
  const { data, stopBot, busy } = useAppData();
  const toast = useToast();
  const [stopOpen, setStopOpen] = useState(false);
  const [trades, setTrades] = useState<TradeDTO[]>([]);
  const [selectedTrade, setSelectedTrade] = useState<TradeDTO | null>(null);

  const bot = getBot(params.slug);
  const run: RunDTO | undefined = data?.runs.find((item) => item.botSlug === params.slug);
  const running = run?.status === "running";
  const activeDeriv = data?.deriv.accounts.find(
    (item) => item.accountId === data?.deriv.activeAccountId
  );
  const isDeriv = data?.dataSource === "deriv";
  const currency = activeDeriv?.currency ?? data?.account?.currency ?? "USD";
  const runId = run?.id;
  const runTradeCount = run?.trades;

  useEffect(() => {
    if (!runId) {
      setTrades([]);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        if (active) {
          setTrades(payload.trades ?? []);
        }
      } catch {
        /* ignore */
      }
    };
    void load();
    const interval = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [runId, runTradeCount, running]);

  if (!bot) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="kicker">Not found</p>
        <h1 className="display mt-3 text-2xl text-white">That bot doesn&apos;t exist.</h1>
        <Link href="/app/bots" className="btn btn-ghost mt-6 h-10 px-5 text-[12.5px]">
          Back to the lineup
        </Link>
      </div>
    );
  }

  const equity = run?.equity?.length ? run.equity.map((point) => point.v) : [];
  const positive = (run?.pnl ?? 0) >= 0;
  const emotion = emotionForRun(run);

  const handleStop = async () => {
    try {
      await stopBot(bot.slug);
      setStopOpen(false);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="space-y-8 pb-4">
      <Link
        href="/app/bots"
        className="inline-flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-white"
      >
        <ChevronLeft size={14} /> The lineup
      </Link>

      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="relative">
            <span
              className="absolute -inset-3 rounded-full blur-2xl"
              style={{ background: `${bot.accent}22` }}
            />
            <BotGlyph bot={bot} size={78} className="relative rounded-[24px]" emotion={emotion} active={running} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="display text-[36px] leading-none text-white sm:text-[44px]">{bot.name}</h1>
              <RiskBadge risk={bot.risk} />
              <FloorPill pct={bot.winRateFloor} />
              {run ? (
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em]",
                    running
                      ? "border-mint/20 bg-mint/[0.08] text-mint"
                      : "border-white/10 bg-white/[0.05] text-muted"
                  )}
                >
                  {running ? "Running" : "Stopped"}
                </span>
              ) : null}
            </div>
            <p className="mt-2.5 max-w-lg text-[13px] leading-relaxed text-muted">{bot.tagline}</p>
            <p className="mt-2 flex items-center gap-2 text-[11px] text-faint">
              <span className="live-dot !size-1.5" /> {bot.symbolLabel} · {bot.strategy}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {running ? (
            <>
              <Link
                href={`/app/bots/${bot.slug}/configure`}
                className="btn btn-ghost h-11 px-4 text-[13px]"
              >
                <SlidersHorizontal size={14} /> Adjust
              </Link>
              <button
                onClick={() => setStopOpen(true)}
                className="btn btn-ghost h-11 px-5 text-[13px]"
              >
                <Pause size={15} /> Stop bot
              </button>
              <span className="hidden rounded-full border border-mint/20 bg-mint/[0.07] px-3 py-2 text-[11px] text-mint sm:flex sm:items-center sm:gap-1.5">
                <ShieldCheck size={12} /> Protected
              </span>
            </>
          ) : (
            <Link
              href={`/app/bots/${bot.slug}/configure`}
              className="btn btn-primary h-11 px-6 text-[13px]"
            >
              <Play size={15} /> Start {bot.name}
            </Link>
          )}
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className="card relative overflow-hidden p-4 sm:p-5">
            <div
              className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full blur-[70px] opacity-30"
              style={{ background: `radial-gradient(circle, ${bot.accent}, transparent 68%)` }}
            />
            <div className="relative">
              <LiveChart symbol={bot.symbol} accent={bot.accent} decimals={bot.symbol === "R_10" || bot.symbol === "R_25" ? 3 : 2} height={250} />
            </div>
            <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-[10.5px] text-muted">
                  <span className="live-dot !size-1.5" /> Live ticks
                </span>
                <span className="text-white/15">·</span>
                <span className="text-[10.5px] text-faint">Every second</span>
              </div>
              {run?.openTrade ? (
                <button
                  type="button"
                  onClick={() => setSelectedTrade(run.openTradeDetail ?? null)}
                  className="flex items-center gap-1.5 rounded-full border border-gold/20 bg-gold/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-gold transition-colors hover:bg-gold/[0.14]"
                >
                  <Clock size={11} /> In trade · {run.openTrade.direction} · {run.openTrade.closesIn}s · details
                </button>
              ) : running ? (
                <span className="flex items-center gap-1.5 text-[10.5px] text-faint">
                  <Clock size={11} /> Next entry in {run?.nextTradeIn ?? 0}s
                </span>
              ) : null}
            </div>
            {run?.openTrade ? (
              <p className="relative mt-2 text-[10.5px] leading-relaxed text-muted">
                {run.openTrade.partial
                  ? run.openTrade.partialReason ?? "Target reached — profit locked on half."
                  : run.openTrade.reason ?? "High-quality setup confirmed."}
              </p>
            ) : null}
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="kicker">This run</p>
                <p
                  className={cn(
                    "num mt-1.5 text-[26px] font-semibold leading-none",
                    positive ? "text-white" : "text-rose"
                  )}
                >
                  {money(run?.pnl ?? 0, currency, true)}
                </p>
              </div>
              {run ? (
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-faint">win rate</p>
                  <p className="num mt-1 text-[18px] font-semibold text-white">
                    {run.winRate.toFixed(1)}%
                  </p>
                </div>
              ) : (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[10.5px] text-muted">
                  Not started yet
                </span>
              )}
            </div>

            <div className="relative mt-4">
              {equity.length > 1 ? (
                <PortfolioChart
                  data={equity}
                  color={positive ? bot.accent : "#ff7189"}
                  height={150}
                  startLabel="run start"
                  endLabel="now"
                />
              ) : (
                <div className="flex h-[150px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.015] text-center">
                  <Sparkles size={18} className="text-faint" />
                  <p className="mt-2 text-[12px] text-muted">Your first trades appear here</p>
                  <p className="mt-0.5 text-[10px] text-faint">Modeled · {bot.modeledWinRate}% win rate · {bot.winRateFloor}% floor</p>
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Trades", run ? String(run.trades) : "—"],
                ["Wins", run ? String(run.wins) : "—"],
                ["Worst dip", run ? money(run.maxDrawdown, currency) : "—"],
                ["Live position", money((run?.stake ?? bot.stakeBase) * (run?.guard.factor ?? 1), currency)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                  <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">{label}</p>
                  <p className="num mt-1 text-[12.5px] font-semibold text-white">{value}</p>
                </div>
              ))}
            </div>
          </section>

          {trades.length ? (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4">
                <div>
                  <p className="kicker">Recent trades</p>
                  <p className="mt-1 text-[11px] text-faint">Paper execution · live market prices</p>
                </div>
                <span className="text-[10.5px] text-muted">{run?.trades ?? trades.length} total</span>
              </div>
              <div className="divide-y divide-white/[0.05] border-t border-white/[0.05]">
                {trades.slice(0, 10).map((trade) => (
                  <button
                    key={trade.id}
                    type="button"
                    onClick={() => setSelectedTrade(trade)}
                    className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.025]"
                  >
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg",
                        trade.outcome === "win"
                          ? "bg-mint/[0.09] text-mint"
                          : "bg-rose/[0.09] text-rose"
                      )}
                    >
                      {trade.outcome === "win" ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium text-white">
                        {trade.direction}{" "}
                        <span className="font-normal text-muted">
                          · {trade.entryPrice.toFixed(2)} → {trade.exitPrice?.toFixed(2) ?? "—"}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[10px] text-faint">
                        {trade.closedAt ? timeAgo(trade.closedAt) : "—"} · on {money(trade.stake, currency)}
                      </p>
                      <p className="mt-0.5 truncate text-[9.5px] text-faint">
                        {trade.exitReason ?? trade.entryReason ?? (trade.outcome === "win" ? "Closed in profit." : "Closed with a controlled loss.")}
                      </p>
                    </div>
                    <p
                      className={cn(
                        "num text-[12.5px] font-semibold",
                        trade.pnl >= 0 ? "text-mint" : "text-rose"
                      )}
                    >
                      {money(trade.pnl, currency, true)}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section className="card p-5">
            <p className="kicker">Inside {bot.name}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {bot.highlights.map((highlight, index) => (
                <div key={highlight} className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5">
                  <span
                    className="grid size-6 place-items-center rounded-full border text-[9px] font-semibold"
                    style={{
                      borderColor: `${bot.accent}30`,
                      background: `${bot.accent}12`,
                      color: bot.accent,
                    }}
                  >
                    {index + 1}
                  </span>
                  <p className="mt-2.5 text-[11.5px] font-medium leading-snug text-white">{highlight}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="kicker">Risk Guard</p>
              <GuardPill level={run?.riskLevel ?? 0} paused={run?.guard.paused ?? false} label={run?.guard.label} />
            </div>
            <div className="mt-3.5 flex items-start gap-3">
              <span
                className={cn(
                  "grid size-10 place-items-center rounded-2xl border",
                  run?.guard.active
                    ? "border-violet/30 bg-violet/15 text-[#c4baff]"
                    : "border-mint/20 bg-mint/[0.08] text-mint"
                )}
              >
                <ShieldCheck size={18} />
              </span>
              <div>
                <p className="text-[13px] font-medium text-white">{run?.guard.label ?? "Protected"}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  {run?.guard.detail ?? "Full sizing. The guard is standing by."}
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2 border-t border-white/[0.05] pt-3.5 text-[10.5px]">
              <div className="flex justify-between">
                <span className="text-faint">Position scale</span>
                <span className="num text-white">{Math.round((run?.guard.factor ?? 1) * 100)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-faint">Peak profit</span>
                <span className="num text-white">{money(run?.peakPnl ?? 0, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-faint">Worst dip</span>
                <span className="num text-rose">{money(run?.maxDrawdown ?? 0, currency)}</span>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <p className="kicker">Execution quality</p>
            {(() => {
              const settled = trades.filter((trade) => trade.outcome);
              const sample = settled.slice(0, 30);
              const wins = sample.filter((trade) => trade.outcome === "win");
              const losses = sample.filter((trade) => trade.outcome === "loss");
              const winRate = sample.length ? (wins.length / sample.length) * 100 : 0;
              const grossWin = wins.reduce((sum, trade) => sum + trade.pnl, 0);
              const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0));
              const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;
              return sample.length ? (
                <div className="mt-3.5 space-y-3">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="num text-[26px] font-semibold leading-none text-white">{winRate.toFixed(1)}%</p>
                      <p className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">last {sample.length} settled</p>
                    </div>
                    <span className="rounded-full border border-mint/20 bg-mint/[0.07] px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-mint">measured</span>
                  </div>
                  <div className="space-y-2 border-t border-white/[0.05] pt-3 text-[10.5px]">
                    <div className="flex justify-between"><span className="text-faint">Profit factor</span><span className="num text-white">{profitFactor.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span className="text-faint">Avg win</span><span className="num text-mint">{money(wins.length ? grossWin / wins.length : 0, currency)}</span></div>
                    <div className="flex justify-between"><span className="text-faint">Avg loss</span><span className="num text-rose">{money(losses.length ? grossLoss / losses.length : 0, currency)}</span></div>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">Waiting for the first settled contract.</p>
              );
            })()}
          </div>

          <div className="card p-5">
            <p className="kicker">Bot settings</p>
            <div className="mt-3.5 space-y-3 text-[11.5px]">
              {[
                ["Market", bot.symbolLabel],
                ["Strategy", bot.strategy],
                ["Max hold", `${bot.durationSec}s`],
                ["Reset", `${bot.intervalSec}s`],
                ["Min payout", `${(run?.minPayout ?? bot.minPayout).toFixed(2)}×`],
                ["Win-rate floor", `${bot.winRateFloor}%`],
                ["Entry filter", "A+ only"],
                ["Sizing", run?.riskTier ?? bot.risk],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <span className="text-faint">{label}</span>
                  <span className="text-right text-white">{value}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="px-1 text-[9.5px] leading-relaxed text-faint">
            {isDeriv
              ? "Settled Deriv contracts. Past results do not predict future returns."
              : "Simulated results using live Deriv ticks. Not live performance."}
          </p>

          {!running ? (
            <Link
              href={`/app/bots/${bot.slug}/configure`}
              className="btn btn-primary h-12 w-full text-[13.5px]"
            >
              <Zap size={15} /> Wake {bot.name} up
            </Link>
          ) : null}
        </aside>
      </div>

      <TradeDetailSheet trade={selectedTrade} currency={currency} onClose={() => setSelectedTrade(null)} />

      <Sheet
        open={stopOpen}
        onClose={() => setStopOpen(false)}
        title={`Stop ${bot.name}?`}
        description="Your bot stops opening new positions. Any open trade is settled at the current market price."
        footer={
          <div className="flex gap-2.5">
            <button onClick={() => setStopOpen(false)} className="btn btn-ghost h-12 flex-1 text-[13px]">
              Keep running
            </button>
            <button
              onClick={handleStop}
              disabled={busy === `stop:${bot.slug}`}
              className="btn btn-danger h-12 flex-1 text-[13px]"
            >
              {busy === `stop:${bot.slug}` ? "Stopping…" : "Stop bot"}
            </button>
          </div>
        }
      >
        <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
          <span className="text-[11.5px] text-muted">Profit this run</span>
          <span className={cn("num text-[15px] font-semibold", positive ? "text-mint" : "text-rose")}>
            {money(run?.pnl ?? 0, currency, true)}
          </span>
        </div>
      </Sheet>

    </div>
  );
}
