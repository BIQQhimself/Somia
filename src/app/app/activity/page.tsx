"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { motion } from "framer-motion";
import { useAppData } from "@/components/app/AppDataProvider";
import { Chip, SourceBadge } from "@/components/ui/Pills";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { TradeDetailSheet } from "@/components/trades/TradeDetailSheet";
import { getBot } from "@/lib/bots";
import type { TradeDTO } from "@/lib/types";
import { cn, environmentLabel, money, timeAgo } from "@/lib/utils";

type ActivityPayload = {
  trades: TradeDTO[];
  days: { key: string; label: string; pnl: number; trades: number }[];
  dataSource?: "deriv" | "simulated";
};

export default function ActivityPage() {
  const { data } = useAppData();
  const [payload, setPayload] = useState<ActivityPayload | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const [visible, setVisible] = useState(20);
  const [selectedTrade, setSelectedTrade] = useState<TradeDTO | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/activity", { cache: "no-store" });
        if (!response.ok) return;
        const json = (await response.json()) as ActivityPayload;
        if (active) setPayload(json);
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
  }, []);

  const trades = payload?.trades ?? [];
  const days = payload?.days ?? [];
  const filtered = filter === "All" ? trades : trades.filter((trade) => trade.botSlug === filter);

  if (!data) return null;

  const isDeriv = data.dataSource === "deriv";
  const activeDeriv = data.deriv.accounts.find((item) => item.accountId === data.deriv.activeAccountId);
  const currency = activeDeriv?.currency ?? "USD";
  const today = days[days.length - 1];
  const maxAbs = Math.max(1, ...days.map((day) => Math.abs(day.pnl)));
  const activeBots = Array.from(new Set(trades.map((trade) => trade.botSlug)));
  const weekPnl = days.reduce((sum, day) => sum + day.pnl, 0);
  const weekTrades = days.reduce((sum, day) => sum + day.trades, 0);

  return (
    <div className="space-y-9">
      <header className="flex flex-col gap-5 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker mb-3">Night log / every move</p>
          <h1 className="display text-[36px] leading-[0.94] text-white sm:text-[54px]">
            Activity,
            <br />
            <span className="serif-accent text-[1.08em] text-mint-soft">quietly logged.</span>
          </h1>
          <p className="mt-4 max-w-lg text-[13px] leading-relaxed text-muted">
            {isDeriv
              ? `Live contracts from your Deriv ${activeDeriv?.accountType ?? "account"}. Nothing is simulated here.`
              : "Paper trades, real ticks. Nothing happens without a record."}
          </p>
        </div>
        <div className="flex">
          {isDeriv ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.07] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-mint">
              <span className="size-1.5 rounded-full bg-mint" />
              Deriv {activeDeriv?.accountType ?? "account"}
            </span>
          ) : (
            <SourceBadge source={data.feed.source} />
          )}
        </div>
      </header>

      <section className="border-y border-white/[0.07]">
        <div className="ledger-strip">
          <div className="px-4 py-4 sm:px-6">
            <p className="kicker">Today</p>
            <p className={cn("num mt-2 text-[18px] font-medium leading-none sm:text-[22px]", (today?.pnl ?? 0) >= 0 ? "text-mint" : "text-rose")}>
              {money(today?.pnl ?? 0, currency, true)}
            </p>
            <p className="mt-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">{today?.trades ?? 0} trades</p>
          </div>
          <div className="px-4 py-4 sm:px-6">
            <p className="kicker">7 days</p>
            <p className="num mt-2 text-[18px] font-medium leading-none sm:text-[22px] text-white">{money(weekPnl, currency, true)}</p>
            <p className="mt-1.5 flex items-center gap-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
              <TrendingUp size={9} className="text-mint" /> {weekTrades} trades
            </p>
          </div>
          <div className="px-4 py-4 sm:px-6">
            <p className="kicker">Win rate</p>
            <p className="num mt-2 text-[18px] font-medium leading-none sm:text-[22px] text-white">{data.stats.winRate.toFixed(0)}%</p>
            <p className="mt-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">{data.stats.totalTrades} trades</p>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="display text-[22px] font-semibold leading-none tracking-[-0.035em] text-white">Daily rhythm</h2>
            <p className="mt-1.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">Profit and loss / last 7 days</p>
          </div>
          <span className="flex items-center gap-3 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
            <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-mint" /> profit</span>
            <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-rose" /> loss</span>
          </span>
        </div>

        <div className="flex h-[172px] items-center gap-2 border-y border-white/[0.07] py-4 sm:gap-4">
          {days.map((day, index) => {
            const positive = day.pnl >= 0;
            const height = day.trades ? Math.max(4, (Math.abs(day.pnl) / maxAbs) * 58) : 0;
            return (
              <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-center gap-2">
                <div className="relative flex h-[130px] w-full flex-col justify-center">
                  <div className="absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
                  <div className="flex h-1/2 items-end justify-center pb-px">
                    {positive && height ? (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height }}
                        transition={{ duration: 0.7, delay: index * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                        className="w-full max-w-8 rounded-t-[3px] bg-gradient-to-t from-mint/20 to-mint/80"
                        title={`${day.key}: ${money(day.pnl, currency, true)}`}
                      />
                    ) : null}
                  </div>
                  <div className="flex h-1/2 items-start justify-center pt-px">
                    {!positive && height ? (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height }}
                        transition={{ duration: 0.7, delay: index * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                        className="w-full max-w-8 rounded-b-[3px] bg-gradient-to-b from-rose/20 to-rose/80"
                        title={`${day.key}: ${money(day.pnl, currency, true)}`}
                      />
                    ) : null}
                  </div>
                </div>
                <span className={cn("font-mono text-[8px] uppercase tracking-[0.08em]", day.trades ? "text-muted" : "text-faint")}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Chip active={filter === "All"} onClick={() => setFilter("All")}>
          All
        </Chip>
        {activeBots.map((slug) => (
          <Chip key={slug} active={filter === slug} onClick={() => setFilter(slug)}>
            {getBot(slug)?.name ?? slug}
          </Chip>
        ))}
        <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.12em] text-faint sm:block">
          {filtered.length} trades
        </span>
      </div>

      <section>
        {!payload ? (
          <div className="space-y-3 border-t border-white/[0.07] pt-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-xl bg-white/[0.025]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center border-y border-white/[0.07] px-5 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-white/[0.04] text-faint">
              <TrendingDown size={20} />
            </span>
            <p className="mt-3 text-[13px] font-medium text-white">No trades here yet</p>
            <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-muted">
              Start a bot and its entries will show up here within a minute.
            </p>
          </div>
        ) : (
          <>
            <div className="border-t border-white/[0.07]">
              {filtered.slice(0, visible).map((trade) => {
                const bot = getBot(trade.botSlug);
                return (
                  <button
                    key={trade.id}
                    type="button"
                    onClick={() => setSelectedTrade(trade)}
                    className="grid w-full grid-cols-[52px_1fr_auto] items-start gap-3 border-b border-white/[0.06] py-4 text-left transition-colors hover:bg-white/[0.025] sm:grid-cols-[76px_1fr_auto] sm:gap-5"
                  >
                    <div className="pt-0.5">
                      <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-faint">
                        {trade.closedAt ? timeAgo(trade.closedAt) : "now"}
                      </p>
                    </div>
                    <div className="flex min-w-0 items-start gap-3">
                      {bot ? <BotGlyph bot={bot} size={34} /> : null}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-medium text-white">
                          {trade.botName}
                          <span className="ml-1.5 font-normal text-muted">/ {trade.direction}</span>
                          <span
                            className={cn(
                              "ml-2 rounded-full border px-1.5 py-0.5 align-middle font-mono text-[7px] uppercase tracking-[0.06em]",
                              trade.environment === "real"
                                ? "border-gold/25 bg-gold/[0.08] text-gold"
                                : trade.environment === "demo"
                                  ? "border-mint/20 bg-mint/[0.07] text-mint"
                                  : "border-white/[0.07] bg-white/[0.03] text-faint"
                            )}
                          >
                            {environmentLabel(trade.environment, trade.broker)}
                          </span>
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[8.5px] text-faint">
                          <span className="num">
                            {trade.marketLabel ?? trade.symbol} / {trade.entryPrice.toFixed(2)} → {trade.exitPrice?.toFixed(2) ?? "open"}
                          </span>
                          <span>/</span>
                          <span>on {money(trade.stake, currency)}</span>
                        </p>
                        <p className="mt-1 line-clamp-1 text-[9.5px] text-faint/80">
                          {trade.exitReason ?? trade.entryReason ?? (trade.outcome === "win" ? "Closed in profit." : "Closed with a controlled loss.")}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={cn("num flex items-center justify-end gap-0.5 text-[13px] font-medium", trade.pnl >= 0 ? "text-mint" : "text-rose")}>
                        {trade.pnl >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                        {money(trade.pnl, currency, true)}
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">{trade.outcome}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            {visible < filtered.length ? (
              <button
                onClick={() => setVisible((value) => value + 20)}
                className="w-full border-b border-white/[0.06] py-4 font-mono text-[9px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-white"
              >
                Show more
              </button>
            ) : null}
          </>
        )}
      </section>

      <p className="text-center font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
        Demo and live trades on Deriv / not financial advice
      </p>

      <TradeDetailSheet trade={selectedTrade} currency={currency} onClose={() => setSelectedTrade(null)} />
    </div>
  );
}
