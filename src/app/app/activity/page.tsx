"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { motion } from "framer-motion";
import { useAppData } from "@/components/app/AppDataProvider";
import { Chip, SourceBadge } from "@/components/ui/Pills";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { getBot } from "@/lib/bots";
import type { TradeDTO } from "@/lib/types";
import { cn, environmentLabel, money, timeAgo } from "@/lib/utils";

type ActivityPayload = {
  trades: TradeDTO[];
  days: { key: string; label: string; pnl: number; trades: number }[];
};

export default function ActivityPage() {
  const { data } = useAppData();
  const [payload, setPayload] = useState<ActivityPayload | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const [visible, setVisible] = useState(20);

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

  const today = days[days.length - 1];
  const maxAbs = Math.max(1, ...days.map((day) => Math.abs(day.pnl)));
  const activeBots = Array.from(new Set(trades.map((trade) => trade.botSlug)));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker mb-2.5">Every move</p>
          <h1 className="display text-[30px] leading-[1.04] text-white sm:text-[38px]">
            Activity,{" "}
            <span className="serif-accent text-[1.1em] text-mint-soft">quietly logged.</span>
          </h1>
          <p className="mt-2 text-[13px] text-muted">
            Paper trades, real ticks. Nothing happens without a record.
          </p>
        </div>
        <div className="flex">
          <SourceBadge source={data.feed.source} />
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="card p-3.5 sm:p-4">
          <p className="kicker !text-[8.5px] sm:!text-[9px]">Today</p>
          <p
            className={cn(
              "num mt-2 text-[17px] font-semibold leading-none sm:text-[22px]",
              (today?.pnl ?? 0) >= 0 ? "text-mint" : "text-rose"
            )}
          >
            {money(today?.pnl ?? 0, "USD", true)}
          </p>
          <p className="mt-1.5 text-[9.5px] text-faint sm:text-[10.5px]">{today?.trades ?? 0} trades</p>
        </div>
        <div className="card p-3.5 sm:p-4">
          <p className="kicker !text-[8.5px] sm:!text-[9px]">7 days</p>
          <p className="num mt-2 text-[17px] font-semibold leading-none text-white sm:text-[22px]">
            {money(days.reduce((sum, day) => sum + day.pnl, 0), "USD", true)}
          </p>
          <p className="mt-1.5 flex items-center gap-1 text-[9.5px] text-faint sm:text-[10.5px]">
            <TrendingUp size={9} className="text-mint" /> {days.reduce((sum, day) => sum + day.trades, 0)} trades
          </p>
        </div>
        <div className="card p-3.5 sm:p-4">
          <p className="kicker !text-[8.5px] sm:!text-[9px]">Win rate</p>
          <p className="num mt-2 text-[17px] font-semibold leading-none text-white sm:text-[22px]">
            {data.stats.winRate.toFixed(0)}%
          </p>
          <p className="mt-1.5 text-[9.5px] text-faint sm:text-[10.5px]">{data.stats.totalTrades} trades</p>
        </div>
      </div>

      <section className="card p-5">
        <div className="flex items-end justify-between">
          <div>
            <p className="kicker">Daily rhythm</p>
            <p className="mt-1 text-[11px] text-faint">Profit and loss by day, last 7 days</p>
          </div>
          <span className="flex items-center gap-3 text-[9.5px] text-faint">
            <span className="flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-mint" /> profit
            </span>
            <span className="flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-rose" /> loss
            </span>
          </span>
        </div>

        <div className="mt-5 flex h-[150px] items-center gap-2 sm:gap-3">
          {days.map((day, index) => {
            const positive = day.pnl >= 0;
            const height = day.trades ? Math.max(4, (Math.abs(day.pnl) / maxAbs) * 62) : 0;
            return (
              <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-center gap-1.5">
                <div className="relative flex h-[130px] w-full flex-col justify-center">
                  <div className="absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
                  <div className="flex h-1/2 items-end justify-center pb-px">
                    {positive && height ? (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height }}
                        transition={{ duration: 0.7, delay: index * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                        className="w-full max-w-7 rounded-t-md bg-gradient-to-t from-mint/25 to-mint/80"
                        title={`${day.key}: ${money(day.pnl, "USD", true)}`}
                      />
                    ) : null}
                  </div>
                  <div className="flex h-1/2 items-start justify-center pt-px">
                    {!positive && height ? (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height }}
                        transition={{ duration: 0.7, delay: index * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                        className="w-full max-w-7 rounded-b-md bg-gradient-to-b from-rose/25 to-rose/80"
                        title={`${day.key}: ${money(day.pnl, "USD", true)}`}
                      />
                    ) : null}
                  </div>
                </div>
                <span className={cn("text-[9px] font-medium", day.trades ? "text-muted" : "text-faint")}>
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
        <span className="ml-auto hidden text-[11px] text-faint sm:block">{filtered.length} trades</span>
      </div>

      <section className="card overflow-hidden">
        {!payload ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-xl bg-white/[0.03]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-white/[0.04] text-faint">
              <TrendingDown size={20} />
            </span>
            <p className="mt-3 text-[13px] font-medium text-white">No trades here yet</p>
            <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-muted">
              Start a bot and its entries will show up here within a minute.
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-white/[0.05]">
              {filtered.slice(0, visible).map((trade) => {
                const bot = getBot(trade.botSlug);
                return (
                  <div key={trade.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    {bot ? <BotGlyph bot={bot} size={32} /> : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-white">
                        {trade.botName}
                        <span className="ml-1.5 font-normal text-muted">· {trade.direction}</span>
                        <span
                          className={cn(
                            "ml-1.5 rounded-full border px-1.5 py-0.5 align-middle text-[8px] font-semibold uppercase tracking-[0.06em]",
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
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-faint">
                        <span className="num">
                          {trade.marketLabel ?? trade.symbol} · {trade.entryPrice.toFixed(2)} →{" "}
                          {trade.exitPrice?.toFixed(2) ?? "open"}
                        </span>
                        <span>·</span>
                        {trade.closedAt ? timeAgo(trade.closedAt) : "just now"}
                      </p>
                      <p className="mt-0.5 truncate text-[9.5px] text-faint">
                        {trade.exitReason ?? trade.entryReason ?? (trade.outcome === "win" ? "Closed in profit." : "Closed with a controlled loss.")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="hidden rounded-full border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 text-[9.5px] text-faint sm:block">
                        on {money(trade.stake, "USD")}
                      </span>
                      <div className="text-right">
                        <p
                          className={cn(
                            "num flex items-center justify-end gap-0.5 text-[12.5px] font-semibold",
                            trade.pnl >= 0 ? "text-mint" : "text-rose"
                          )}
                        >
                          {trade.pnl >= 0 ? (
                            <ArrowUpRight size={11} />
                          ) : (
                            <ArrowDownRight size={11} />
                          )}
                          {money(trade.pnl, "USD", true)}
                        </p>
                        <p className="text-[9px] uppercase tracking-[0.1em] text-faint">{trade.outcome}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {visible < filtered.length ? (
              <button
                onClick={() => setVisible((value) => value + 20)}
                className="w-full border-t border-white/[0.05] py-3.5 text-[12px] font-medium text-muted transition-colors hover:text-white"
              >
                Show more
              </button>
            ) : null}
          </>
        )}
      </section>

      <p className="text-center text-[10px] text-faint">
        Demo and live trades on Deriv. Not financial advice.
      </p>
    </div>
  );
}
