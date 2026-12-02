"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Flame,
  Lock,
  Moon,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { AnimatedMoney } from "@/components/ui/AnimatedMoney";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { PortfolioChart } from "@/components/charts/PortfolioChart";
import { BotRunCard } from "@/components/bots/BotRunCard";
import { StartBotSheet } from "@/components/bots/StartBotSheet";
import { SourceBadge } from "@/components/ui/Pills";
import { BADGES } from "@/lib/gamification";
import { BadgeIcon } from "@/components/ui/BadgeIcon";
import { BOTS, getBot, type BotDefinition } from "@/lib/bots";
import type { DashboardData } from "@/lib/types";
import { cn, environmentLabel, greeting, money, timeAgo } from "@/lib/utils";

export default function DashboardPage() {
  const { data } = useAppData();
  const [sheetBot, setSheetBot] = useState<BotDefinition | null>(null);
  if (!data) return null;

  const { stats, profile, runs, equity } = data;
  const activeRuns = runs.filter((run) => run.status === "running");
  const idleBots = BOTS.filter((bot) => !activeRuns.some((run) => run.botSlug === bot.slug));
  const firstName = data.user.name.split(" ")[0];
  const hasCurve = equity.length > 1;
  const chartValues = hasCurve ? equity.map((point) => point.v) : [stats.balance, stats.balance];
  const roi = stats.startingBalance ? (stats.totalPnl / stats.startingBalance) * 100 : 0;
  const activeDeriv = data.deriv.accounts.find((item) => item.accountId === data.deriv.activeAccountId);
  const scopedDeriv = activeRuns.some(
    (run) => run.executionMode === "deriv" && run.derivAccountId === activeDeriv?.accountId
  )
    ? activeDeriv
    : undefined;

  return (
    <div className="space-y-7 lg:space-y-9">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker mb-2.5 flex items-center gap-2">
            <span className="live-dot !size-1.5" />
            {activeRuns.length ? `${activeRuns.length} bots on watch` : "Night shift paused"}
            <span className="text-white/20">·</span>
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
          </p>
          <h1
            className="display text-[30px] leading-[1.04] text-white sm:text-[38px]"
            suppressHydrationWarning
          >
            {greeting()},{" "}
            <span className="serif-accent pr-1 text-[1.1em] text-mint-soft">{firstName}</span>
          </h1>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {activeRuns.length
              ? "Everything is running smoothly. Your bots are handling the night."
              : "Your bots are resting. Wake one up and let it work while you sleep."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SourceBadge source={data.feed.source} />
          <Link href="/app/bots" className="btn btn-ghost h-10 px-4 text-[12.5px]">
            <Plus size={14} /> New bot
          </Link>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="space-y-8">
          <section className="card relative overflow-hidden p-5 sm:p-7">
            <div
              className="pointer-events-none absolute -right-24 -top-32 size-[320px] rounded-full blur-[70px]"
              style={{ background: "radial-gradient(circle, rgba(62,232,169,0.17), transparent 68%)" }}
            />
            <div
              className="pointer-events-none absolute -bottom-32 -left-20 size-[280px] rounded-full blur-[80px]"
              style={{ background: "radial-gradient(circle, rgba(143,125,255,0.12), transparent 70%)" }}
            />

            <div className="relative flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="kicker">
                    {scopedDeriv ? `Deriv ${scopedDeriv.accountType} balance` : "Somnia practice balance"}
                  </span>
                  <span className="rounded-full border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-medium uppercase tracking-[0.12em] text-faint">
                    {scopedDeriv?.currency ?? "USD"}
                  </span>
                </div>
                <div className="mt-3">
                  <AnimatedMoney
                    value={stats.balance}
                    className="num block text-[42px] font-semibold leading-none tracking-[-0.045em] text-white sm:text-[54px]"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold",
                      stats.todayPnl >= 0
                        ? "border-mint/20 bg-mint/[0.09] text-mint"
                        : "border-rose/20 bg-rose/[0.09] text-rose"
                    )}
                  >
                    {stats.todayPnl >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                    {money(stats.todayPnl, scopedDeriv?.currency ?? "USD", true)} today
                  </span>
                  <span className="text-[11px] text-faint">
                    all-time {money(stats.totalPnl, scopedDeriv?.currency ?? "USD", true)} · {roi >= 0 ? "+" : ""}
                    {roi.toFixed(1)}%
                  </span>
                </div>
                {stats.todayPnl > 0 ? (
                  <p className="mt-2.5 flex items-center gap-1.5 text-[10.5px] text-mint/70 sm:hidden">
                    <Moon size={10} /> {money(stats.todayPnl, scopedDeriv?.currency ?? "USD", true)} earned overnight
                  </p>
                ) : null}
              </div>

              <div className="hidden shrink-0 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3 text-right sm:block">
                <p className="kicker">While you slept</p>
                <p
                  className={cn(
                    "num mt-1.5 text-[18px] font-semibold",
                    stats.todayPnl >= 0 ? "text-white" : "text-rose"
                  )}
                >
                  {money(stats.todayPnl, "USD", true)}
                </p>
                <p className="mt-0.5 flex items-center justify-end gap-1 text-[9.5px] text-faint">
                  <Moon size={9} /> {stats.todayTrades} trades
                </p>
              </div>
            </div>

            <div className="relative mt-5">
              <PortfolioChart
                data={chartValues}
                height={142}
                startLabel="7 days"
                endLabel="now"
                className={cn(!hasCurve && "opacity-60")}
              />
              {!hasCurve ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded-full border border-white/10 bg-[#0b0e13]/80 px-3 py-1.5 text-[10.5px] text-muted backdrop-blur">
                    Your curve starts with your first bot
                  </span>
                </div>
              ) : null}
            </div>

            <div className="relative mt-4 grid grid-cols-3 divide-x divide-white/[0.06] border-t border-white/[0.06] pt-4">
              <HeroStat label="Today" value={money(stats.todayPnl, "USD", true)} tone={stats.todayPnl >= 0 ? "mint" : "rose"} />
              <HeroStat label="Active bots" value={`${stats.activeCount}`} suffix="/ 5" />
              <HeroStat label="Win rate · 7d" value={`${stats.winRate.toFixed(1)}`} suffix="%" />
            </div>

            <div className="relative mt-5 flex items-center gap-3">
              <Link href="/app/bots" className="btn btn-primary h-11 flex-1 px-5 text-[13px] sm:flex-none">
                <Sparkles size={15} /> Wake a bot
              </Link>
              <Link
                href="/app/activity"
                className="btn btn-ghost h-11 flex-1 px-5 text-[13px] sm:flex-none"
              >
                Activity <ArrowRight size={14} />
              </Link>
            </div>
          </section>

          <section>
            <SectionHeading
              title="Your night shift"
              subtitle={`${activeRuns.length} of 5 slots filled`}
              action={
                activeRuns.length ? (
                  <Link href="/app/bots" className="flex items-center gap-1 text-[12px] text-muted hover:text-white">
                    Manage <ChevronRight size={13} />
                  </Link>
                ) : null
              }
            />
            {activeRuns.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeRuns.map((run) => (
                  <BotRunCard key={run.id} run={run} />
                ))}
              </div>
            ) : (
              <EmptyRuns onStart={() => setSheetBot(getBot("aurora") ?? null)} />
            )}
          </section>

          {idleBots.length ? (
            <section>
              <SectionHeading
                title="Ready to work"
                subtitle="Hand-tuned, beginner-safe, fully automatic"
                action={
                  <Link href="/app/bots" className="flex items-center gap-1 text-[12px] text-muted hover:text-white">
                    All bots <ChevronRight size={13} />
                  </Link>
                }
              />
              <div className="grid gap-3 sm:grid-cols-2">
                {idleBots.slice(0, 2).map((bot) => (
                  <IdleBotCard key={bot.slug} bot={bot} onStart={() => setSheetBot(bot)} />
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <SectionHeading
              title="Recent activity"
              subtitle="The last few moves"
              action={
                <Link href="/app/activity" className="flex items-center gap-1 text-[12px] text-muted hover:text-white">
                  See all <ChevronRight size={13} />
                </Link>
              }
            />
            <div className="card divide-y divide-white/[0.05] overflow-hidden">
              {data.recentTrades.length ? (
                data.recentTrades.slice(0, 4).map((trade) => (
                  <div key={trade.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl",
                        trade.outcome === "win"
                          ? "bg-mint/[0.09] text-mint"
                          : "bg-rose/[0.09] text-rose"
                      )}
                    >
                      {trade.outcome === "win" ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-white">
                        {trade.botName} · {trade.direction}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-faint">
                        {trade.marketLabel ?? trade.symbol} · {environmentLabel(trade.environment, trade.broker)} ·{" "}
                        {trade.closedAt ? timeAgo(trade.closedAt) : "just now"}
                      </p>
                      <p className="mt-0.5 truncate text-[9.5px] text-faint">
                        {trade.exitReason ?? trade.entryReason ?? (trade.outcome === "win" ? "Closed in profit." : "Closed with a controlled loss.")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={cn(
                          "num text-[13px] font-semibold",
                          trade.pnl >= 0 ? "text-mint" : "text-rose"
                        )}
                      >
                        {money(trade.pnl, "USD", true)}
                      </p>
                      <p className="text-[9.5px] uppercase tracking-[0.1em] text-faint">
                        {trade.outcome}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-5 py-8 text-center text-[12px] text-muted">
                  No trades yet. Your first bot will change that.
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <StreakCard profile={profile} />
          <TrophyCard badges={profile.badges} />
          <GuardCard />
        </aside>
      </div>

      <p className="mx-auto max-w-2xl pb-2 text-center text-[10px] leading-relaxed text-faint">
        Somnia is a simulated trading experience powered by Deriv market data. Performance shown is
        modeled, not live trading results, and is not financial advice. Trading involves risk.
      </p>

      <StartBotSheet bot={sheetBot} open={Boolean(sheetBot)} onClose={() => setSheetBot(null)} />
    </div>
  );
}

function HeroStat({
  label,
  value,
  suffix,
  tone,
}: {
  label: string;
  value: string;
  suffix?: string;
  tone?: "mint" | "rose";
}) {
  return (
    <div className="px-3 first:pl-0 last:pr-0">
      <p className="kicker !text-[9px]">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1">
        <span
          className={cn(
            "num text-[15px] font-semibold",
            tone === "rose" ? "text-rose" : tone === "mint" ? "text-mint" : "text-white"
          )}
        >
          {value}
        </span>
        {suffix ? <span className="text-[10px] text-faint">{suffix}</span> : null}
      </p>
    </div>
  );
}

function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3.5 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-[16.5px] font-semibold tracking-[-0.025em] text-white">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-[11.5px] text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

function EmptyRuns({ onStart }: { onStart: () => void }) {
  return (
    <div className="card relative overflow-hidden p-6 sm:p-7">
      <div
        className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full blur-[60px]"
        style={{ background: "radial-gradient(circle, rgba(62,232,169,0.14), transparent 70%)" }}
      />
      <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <div className="flex -space-x-3">
          {["aurora", "zen", "pulse"].map((slug, index) => {
            const bot = getBot(slug)!;
            return (
              <span key={slug} style={{ zIndex: 3 - index }} className="relative">
                <BotGlyph bot={bot} size={44} className="ring-4 ring-[#0b0e13]" dim={index > 0} />
              </span>
            );
          })}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-medium text-white">Put your first bot on watch</p>
          <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-muted">
            Aurora trades the trend with tight risk controls — the easiest way to wake up to a curve
            that climbed overnight.
          </p>
        </div>
        <button onClick={onStart} className="btn btn-primary h-10 shrink-0 px-4 text-[12.5px]">
          <Sparkles size={14} /> Start Aurora
        </button>
      </div>
    </div>
  );
}

function IdleBotCard({ bot, onStart }: { bot: BotDefinition; onStart: () => void }) {
  const positive = bot.modeled30d >= 0;
  return (
    <div className="card card-hover relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <BotGlyph bot={bot} size={40} />
          <div>
            <p className="text-[13.5px] font-semibold text-white">{bot.name}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{bot.strategy}</p>
          </div>
        </div>
        <span
          className={cn(
            "num rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
            positive
              ? "border-mint/20 bg-mint/[0.07] text-mint"
              : "border-rose/20 bg-rose/[0.07] text-rose"
          )}
        >
          {positive ? "+" : ""}
          {bot.modeled30d}%
        </span>
      </div>
      <p className="mt-3 line-clamp-2 text-[11px] leading-relaxed text-muted">{bot.tagline}</p>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[10px] text-faint">30-day model</span>
        <button
          onClick={onStart}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 text-[11.5px] font-medium text-white transition-colors hover:bg-white/10"
        >
          Start <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}

function StreakCard({ profile }: { profile: DashboardData["profile"] }) {
  const streak = profile.streak;
  return (
    <div className="card overflow-hidden p-5">
      <div className="flex items-center justify-between">
        <span className="kicker">Winning streak</span>
        <span className="grid size-7 place-items-center rounded-lg bg-gold/10 text-gold">
          <Flame size={14} />
        </span>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <span className="num text-[42px] font-semibold leading-none text-white">{streak}</span>
        <span className="pb-1 text-[12px] text-muted">{streak === 1 ? "day" : "days"}</span>
        {streak >= 3 ? (
          <span className="mb-1.5 ml-auto rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-gold">
            {streak >= 7 ? "Unbroken" : "On a roll"}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
        {streak >= 3
          ? "Consistency compounds. Keep the night shift alive."
          : "A winning day starts a streak. Let a bot run overnight."}
      </p>
      <div className="mt-4 flex items-center justify-between gap-1.5">
        {Array.from({ length: 7 }).map((_, index) => {
          const filled = index >= 7 - Math.min(7, streak);
          return (
            <span
              key={index}
              className={cn(
                "grid h-7 flex-1 place-items-center rounded-md border text-[9px] font-semibold",
                filled
                  ? "border-gold/30 bg-gold/[0.14] text-gold"
                  : "border-white/[0.05] bg-white/[0.02] text-white/20"
              )}
            >
              {filled ? "✓" : "·"}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function TrophyCard({ badges }: { badges: string[] }) {
  const unlocked = BADGES.filter((badge) => badges.includes(badge.id));
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="kicker">Trophy case</span>
        <Link href="/app/profile" className="text-[10.5px] text-muted hover:text-white">
          {unlocked.length} / {BADGES.length}
        </Link>
      </div>
      <div className="mt-3.5 grid grid-cols-4 gap-2">
        {[...BADGES]
          .sort((a, b) => Number(badges.includes(b.id)) - Number(badges.includes(a.id)))
          .slice(0, 4)
          .map((badge) => {
          const has = badges.includes(badge.id);
          return (
            <div key={badge.id} className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "relative grid size-10 place-items-center rounded-xl border",
                  has ? "border-white/15" : "border-white/[0.05] bg-white/[0.02] text-white/15"
                )}
                style={
                  has
                    ? { background: `${badge.accent}18`, color: badge.accent, borderColor: `${badge.accent}35` }
                    : undefined
                }
              >
                {has ? <BadgeIcon badge={badge} size={16} /> : <Lock size={13} />}
              </span>
              <span
                className={cn(
                  "truncate text-center text-[8px] leading-tight",
                  has ? "text-muted" : "text-white/15"
                )}
              >
                {badge.name}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3.5 border-t border-white/[0.05] pt-3 text-[10.5px] leading-relaxed text-faint">
        {unlocked.length
          ? "Your trophy case is filling up. One more milestone tonight?"
          : "Your first trade unlocks First Light."}
      </p>
    </div>
  );
}

function GuardCard() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-violet/20 bg-[linear-gradient(160deg,rgba(143,125,255,0.13),rgba(62,232,169,0.04))] p-5">
      <div
        className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full blur-[50px]"
        style={{ background: "rgba(143,125,255,0.25)" }}
      />
      <div className="relative flex items-center justify-between">
        <span className="kicker !text-[#b9adff]">Risk Guard</span>
        <span className="rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-white/70">
          Automatic
        </span>
      </div>
      <div className="relative mt-3 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl border border-violet/25 bg-violet/15 text-[#c4baff]">
          <ShieldCheck size={19} />
        </span>
        <div>
          <p className="text-[13px] font-medium text-white">Standing guard</p>
          <p className="text-[10.5px] text-white/50">Drawdown protection · 24/7</p>
        </div>
      </div>
      <p className="relative mt-3.5 text-[11px] leading-relaxed text-white/60">
        If a bot starts losing, Somnia shrinks its position size by up to 55% before your balance feels
        it. A daily and weekly loss shield and a profit lock protect all bots together, and you&apos;ll
        always know why.
      </p>
      <div className="relative mt-4 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[62%] rounded-full bg-gradient-to-r from-violet to-mint" />
        </div>
        <span className="text-[9px] font-medium uppercase tracking-[0.1em] text-white/40">sizing</span>
      </div>
    </div>
  );
}
