"use client";

import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { GuardPill, LivePill } from "@/components/ui/Pills";
import { Sparkline } from "@/components/ui/Sparkline";
import { useCountdown } from "@/hooks/useCountdown";
import { getBot } from "@/lib/bots";
import type { RunDTO } from "@/lib/types";
import { cn, money, timeAgo } from "@/lib/utils";
import { useAppData } from "@/components/app/AppDataProvider";

export function BotRunCard({ run, className }: { run: RunDTO; className?: string }) {
  const { data } = useAppData();
  const nextIn = useCountdown(run.nextTradeIn);
  const closesIn = useCountdown(run.openTrade?.closesIn ?? 0);
  const bot = getBot(run.botSlug);
  if (!bot) return null;
  const linkedAccount = data?.deriv.accounts.find((account) => account.accountId === run.derivAccountId);
  const currency = linkedAccount?.currency ?? data?.account?.currency ?? "USD";
  const positive = run.pnl >= 0;
  const equity = run.equity.length > 1 ? run.equity.map((point) => point.v) : [0, 0.001];
  const running = run.status === "running";

  return (
    <Link
      href={`/app/bots/${bot.slug}`}
      className={cn("card card-hover group block overflow-hidden p-4 sm:p-5", className)}
    >
      <div className="flex items-start gap-3.5">
        <BotGlyph bot={bot} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.02em] text-white">
              {bot.name}
            </h3>
            {running ? <span className="live-dot !size-1.5" /> : null}
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-muted">
            {run.marketLabel || bot.symbolLabel} ·{" "}
            {run.executionMode === "deriv"
              ? `Deriv ${run.derivAccountType === "real" ? "real" : "demo"}`
              : "Simulated practice"}
          </p>
        </div>
        <div className="text-right">
          <p
            className={cn(
              "num text-[17px] font-semibold leading-tight",
              positive ? "text-white" : "text-rose"
            )}
          >
            {money(run.pnl, currency, true)}
          </p>
          <p className={cn("mt-0.5 text-[10.5px]", positive ? "text-mint/80" : "text-rose/80")}>
            {run.winRate.toFixed(0)}% win rate
          </p>
        </div>
      </div>

      <div className="mt-2 h-10 overflow-hidden sm:mt-1">
        <Sparkline
          data={equity}
          height={44}
          color={positive ? bot.accent : "#ff617f"}
          strokeWidth={1.7}
          showDot
        />
      </div>

      <div className="relative z-10 mt-1.5 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <LivePill running={running} label={running ? "Running" : "Stopped"} />
          <GuardPill level={run.riskLevel} paused={run.guard.paused} label={run.guard.label} />
        </div>
        <span className="flex items-center gap-1 text-[10.5px] text-faint">
          {running ? (
            run.openTrade ? (
              <>
                <Clock size={11} /> In trade · {closesIn}s
              </>
            ) : (
              <>
                <Clock size={11} /> Next in {nextIn}s
              </>
            )
          ) : (
            <>Stopped {run.lastTradeAt ? timeAgo(run.lastTradeAt) : ""}</>
          )}
          <ArrowUpRight
            size={13}
            className="ml-0.5 text-faint transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
          />
        </span>
      </div>
    </Link>
  );
}
