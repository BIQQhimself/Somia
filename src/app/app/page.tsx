"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { TradeDetailSheet } from "@/components/trades/TradeDetailSheet";
import { FloorPill, SourceBadge } from "@/components/ui/Pills";
import { BADGES } from "@/lib/gamification";
import { BadgeIcon } from "@/components/ui/BadgeIcon";
import { BOTS, getBot, type BotDefinition } from "@/lib/bots";
import type { DashboardData, TradeDTO } from "@/lib/types";
import { cn, environmentLabel, greeting, money, timeAgo } from "@/lib/utils";

export default function DashboardPage() {
  const { data } = useAppData();
  const router = useRouter();
  const [selectedTrade, setSelectedTrade] = useState<TradeDTO | null>(null);
  if (!data) return null;

  const { stats, profile, runs, equity } = data;
  const activeRuns = runs.filter((run) => run.status === "running");
  const idleBots = BOTS.filter((bot) => !activeRuns.some((run) => run.botSlug === bot.slug));
  const firstName = data.user.name.split(" ")[0];
  const hasCurve = equity.length > 1;
  const chartValues = hasCurve ? equity.map((point) => point.v) : [stats.balance, stats.balance];
  const roi = stats.startingBalance ? (stats.totalPnl / stats.startingBalance) * 100 : 0;
  const activeDeriv = data.deriv.accounts.find((item) => item.accountId === data.deriv.activeAccountId);
  const isDeriv = data.dataSource === "deriv";
  const scopedDeriv = isDeriv ? activeDeriv : undefined;
  const currency = scopedDeriv?.currency ?? "USD";

  return (
    <div className="space-y-10 lg:space-y-12">
      <header className="flex flex-col gap-5 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker mb-3 flex flex-wrap items-center gap-2">
            <span className="live-dot !size-1.5" />
            {activeRuns.length ? `${activeRuns.length} bots on watch` : "Night shift paused"}
            <span className="text-white/20">/</span>
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
          </p>
          <h1 className="display text-[34px] leading-[0.98] text-white sm:text-[48px]" suppressHydrationWarning>
            {greeting()},{" "}
            <span className="serif-accent pr-1 text-[1.08em] text-mint-soft">{firstName}</span>
          </h1>
          <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-muted">
            {activeRuns.length ? "Bots are handling the night." : "Wake a bot and let the night work."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDeriv ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.07] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-mint">
              <span className="size-1.5 rounded-full bg-mint" />
              Deriv {scopedDeriv?.accountType ?? "account"}
            </span>
          ) : (
            <SourceBadge source={data.feed.source} />
          )}
          <Link href="/app/bots" className="btn btn-ghost h-10 px-4 text-[12px]">
            <Plus size={14} /> New bot
          </Link>
        </div>
      </header>

      <section className="stage">
        <div className="pointer-events-none absolute -right-32 -top-48 size-[520px] rounded-full bg-mint/[0.08] blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-52 left-1/3 size-[420px] rounded-full bg-violet/[0.08] blur-[110px]" />
        <div className="relative grid lg:grid-cols-[1.04fr_0.96fr]">
          <div className="p-6 sm:p-9">
            <div className="flex flex-wrap items-center gap-2">
              <span className="kicker">{scopedDeriv ? `Deriv ${scopedDeriv.accountType} balance` : "Practice balance"}</span>
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
                {currency}
              </span>
            </div>
            <div className="mt-4">
              <AnimatedMoney
                value={stats.balance}
                className="num block text-[48px] font-medium leading-[0.92] tracking-[-0.06em] text-white sm:text-[72px]"
              />
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium",
                  stats.todayPnl >= 0
                    ? "border-mint/20 bg-mint/[0.08] text-mint"
                    : "border-rose/20 bg-rose/[0.08] text-rose"
                )}
              >
                {stats.todayPnl >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {money(stats.todayPnl, currency, true)} today
              </span>
              <span className="text-[11px] text-faint">
                all-time {money(stats.totalPnl, currency, true)} / {roi >= 0 ? "+" : ""}
                {roi.toFixed(1)}%
              </span>
              <FloorPill pct={78.7} label="78.7% win floor" />
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[10.5px] text-mint/70 sm:hidden">
              <Moon size={10} /> {money(stats.todayPnl, currency, true)} earned overnight
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link href="/app/bots" className="btn btn-primary h-11 px-5 text-[12.5px]">
                <Sparkles size={15} /> Wake a bot
              </Link>
              <Link href="/app/activity" className="btn btn-ghost h-11 px-5 text-[12.5px]">
                Night log <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          <div className="relative flex min-h-[260px] flex-col justify-between border-t border-white/[0.08] p-6 sm:p-7 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between">
              <span className="kicker">Overnight curve</span>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-faint">7 days / now</span>
            </div>
            <div className="relative mt-4 flex-1">
              <PortfolioChart
                data={chartValues}
                height={156}
                showLabels={false}
                className={cn("h-full", !hasCurve && "opacity-50")}
              />
              {!hasCurve ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded-full border border-white/10 bg-[#0c0e16]/80 px-3 py-1.5 text-[10px] text-muted backdrop-blur">
                    Your curve starts with your first bot
                  </span>
                </div>
              ) : null}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/[0.07] pt-4">
              <div>
                <p className="kicker">While you slept</p>
                <p className={cn("num mt-1.5 text-[20px] font-medium", stats.todayPnl >= 0 ? "text-white" : "text-rose")}>
                  {money(stats.todayPnl, currency, true)}
                </p>
              </div>
              <div>
                <p className="kicker">Trades</p>
                <p className="num mt-1.5 text-[20px] font-medium text-white">{stats.todayTrades}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative ledger-strip border-t border-white/[0.08]">
          <HeroStat label="Today" value={money(stats.todayPnl, currency, true)} tone={stats.todayPnl >= 0 ? "mint" : "rose"} />
          <HeroStat label="Active bots" value={`${stats.activeCount}`} suffix="/ 5" />
          <HeroStat label="Win rate / 7d" value={`${stats.winRate.toFixed(1)}`} suffix="%" />
        </div>
      </section>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_350px] xl:gap-12">
        <div className="space-y-11">
          <section>
            <SectionHeading
              title="On watch"
              subtitle={`${activeRuns.length} of 5 slots filled`}
              action={
                activeRuns.length ? (
                  <Link href="/app/bots" className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted hover:text-white">
                    Manage <ChevronRight size={12} />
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
              <EmptyWatch onStart={() => router.push("/app/bots/aurora/configure")} />
            )}
          </section>

          {idleBots.length ? (
            <section>
              <SectionHeading
                title="The roster"
                subtitle="Five specialists"
                action={
                  <Link href="/app/bots" className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted hover:text-white">
                    All bots <ChevronRight size={12} />
                  </Link>
                }
              />
              <div className="border-t border-white/[0.07]">
                {idleBots.slice(0, 3).map((bot, index) => (
                  <RosterRow key={bot.slug} bot={bot} index={index} onStart={() => router.push(`/app/bots/${bot.slug}/configure`)} />
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <SectionHeading
              title="Night log"
              subtitle="The last few moves"
              action={
                <Link href="/app/activity" className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted hover:text-white">
                  See all <ChevronRight size={12} />
                </Link>
              }
            />
            <div className="border-t border-white/[0.07]">
              {data.recentTrades.length ? (
                data.recentTrades.slice(0, 4).map((trade) => (
                  <button
                    key={trade.id}
                    type="button"
                    onClick={() => setSelectedTrade(trade)}
                    className="grid w-full grid-cols-[48px_1fr_auto] items-start gap-3 border-b border-white/[0.06] py-4 text-left transition-colors hover:bg-white/[0.025] sm:grid-cols-[72px_1fr_auto]"
                  >
                    <span className="pt-0.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-faint">
                      {trade.closedAt ? timeAgo(trade.closedAt) : "now"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-white">
                        {trade.botName} <span className="font-normal text-muted">/ {trade.direction}</span>
                      </p>
                      <p className="mt-1 truncate font-mono text-[8px] uppercase tracking-[0.06em] text-faint">
                        {trade.marketLabel ?? trade.symbol} / {environmentLabel(trade.environment, trade.broker)}
                      </p>
                      <p className="mt-1 line-clamp-1 text-[9.5px] text-faint/80">
                        {trade.exitReason ?? trade.entryReason ?? (trade.outcome === "win" ? "Closed in profit." : "Closed with a controlled loss.")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn("num text-[13px] font-medium", trade.pnl >= 0 ? "text-mint" : "text-rose")}>
                        {money(trade.pnl, currency, true)}
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">{trade.outcome}</p>
                    </div>
                  </button>
                ))
              ) : (
                <div className="py-10 text-center text-[12px] text-muted">
                  {isDeriv
                    ? "No Deriv contracts yet. Start a bot and its live orders will appear here."
                    : "No trades yet. Your first bot will change that."}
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
        {isDeriv
          ? `Deriv ${scopedDeriv?.accountType ?? "demo"} execution. Trading involves risk.`
          : "Simulated performance. Not live results or financial advice. Trading involves risk."}
      </p>

      <TradeDetailSheet trade={selectedTrade} currency={currency} onClose={() => setSelectedTrade(null)} />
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
    <div className="px-5 py-4 first:pl-6 last:pr-6 sm:px-7 sm:first:pl-9 sm:last:pr-9">
      <p className="kicker">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span
          className={cn(
            "num text-[16px] font-medium",
            tone === "rose" ? "text-rose" : tone === "mint" ? "text-mint" : "text-white"
          )}
        >
          {value}
        </span>
        {suffix ? <span className="font-mono text-[9px] text-faint">{suffix}</span> : null}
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
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h2 className="display text-[22px] font-semibold leading-none tracking-[-0.035em] text-white">{title}</h2>
        {subtitle ? <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-faint">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

function EmptyWatch({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative border-y border-white/[0.07] py-6">
      <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <div className="flex -space-x-3">
          {["aurora", "zen", "pulse"].map((slug, index) => {
            const bot = getBot(slug)!;
            return (
              <span key={slug} style={{ zIndex: 3 - index }} className="relative">
                <BotGlyph bot={bot} size={46} className="ring-4 ring-[#06070b]" dim={index > 0} />
              </span>
            );
          })}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-white">Put your first bot on watch</p>
          <p className="mt-1 max-w-md text-[12px] leading-relaxed text-muted">
            Aurora starts with tight risk controls. The easiest first bot.
          </p>
        </div>
        <button onClick={onStart} className="btn btn-primary h-10 shrink-0 px-4 text-[12px]">
          <Sparkles size={14} /> Start Aurora
        </button>
      </div>
    </div>
  );
}

function RosterRow({ bot, index, onStart }: { bot: BotDefinition; index: number; onStart: () => void }) {
  return (
    <div className="roster-row grid grid-cols-[28px_1fr_auto] items-center gap-3 border-b border-white/[0.06] px-1 py-4 sm:grid-cols-[34px_1fr_120px_auto] sm:gap-4 sm:px-2">
      <span className="index-num">0{index + 1}</span>
      <div className="flex min-w-0 items-center gap-3.5">
        <BotGlyph bot={bot} size={44} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="display truncate text-[17px] font-semibold text-white">{bot.name}</h3>
            <span className="hidden rounded-full border border-white/[0.08] px-2 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.1em] text-faint sm:inline">
              {bot.risk}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted sm:line-clamp-1">{bot.tagline}</p>
        </div>
      </div>
      <div className="hidden text-right sm:block">
        <p className="num text-[15px] font-medium text-mint">+{bot.modeled30d}%</p>
        <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">30d model</p>
      </div>
      <button
        onClick={onStart}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.035] px-3.5 text-[11px] font-medium text-white transition-colors hover:border-mint/40 hover:bg-mint/[0.08]"
      >
        Start <ArrowUpRight size={12} />
      </button>
    </div>
  );
}

function StreakCard({ profile }: { profile: DashboardData["profile"] }) {
  const streak = profile.streak;
  return (
    <div className="card relative overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-12 -top-12 size-32 rounded-full bg-gold/[0.1] blur-2xl" />
      <div className="relative flex items-center justify-between">
        <span className="kicker">Winning streak</span>
        <span className="grid size-7 place-items-center rounded-lg border border-gold/20 bg-gold/[0.08] text-gold">
          <Flame size={14} />
        </span>
      </div>
      <div className="relative mt-3 flex items-end gap-2">
        <span className="num text-[46px] font-medium leading-none text-white">{streak}</span>
        <span className="pb-1 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">{streak === 1 ? "day" : "days"}</span>
        {streak >= 3 ? (
          <span className="mb-1.5 ml-auto rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-gold">
            {streak >= 7 ? "Unbroken" : "On a roll"}
          </span>
        ) : null}
      </div>
      <p className="relative mt-2.5 text-[11px] leading-relaxed text-muted">
        {streak >= 3 ? "Consistency compounds." : "Run a bot overnight to start one."}
      </p>
      <div className="relative mt-4 flex items-center gap-1.5">
        {Array.from({ length: 7 }).map((_, index) => {
          const filled = index >= 7 - Math.min(7, streak);
          return (
            <span
              key={index}
              className={cn(
                "grid h-8 flex-1 place-items-center rounded-[4px] border font-mono text-[9px]",
                filled
                  ? "border-gold/30 bg-gold/[0.12] text-gold"
                  : "border-white/[0.06] bg-white/[0.015] text-white/15"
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
    <div className="card constellation p-5">
      <div className="flex items-center justify-between">
        <span className="kicker">Trophy case</span>
        <Link href="/app/profile" className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted hover:text-white">
          {unlocked.length} / {BADGES.length}
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {[...BADGES]
          .sort((a, b) => Number(badges.includes(b.id)) - Number(badges.includes(a.id)))
          .slice(0, 4)
          .map((badge) => {
            const has = badges.includes(badge.id);
            return (
              <div key={badge.id} className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    "relative grid size-10 place-items-center rounded-full border",
                    has ? "border-white/15" : "border-white/[0.05] bg-white/[0.015] text-white/15"
                  )}
                  style={
                    has
                      ? { background: `${badge.accent}18`, color: badge.accent, borderColor: `${badge.accent}35` }
                      : undefined
                  }
                >
                  {has ? <BadgeIcon badge={badge} size={16} /> : <Lock size={12} />}
                </span>
                <span className={cn("truncate text-center font-mono text-[7px] uppercase tracking-[0.04em]", has ? "text-muted" : "text-white/15")}>
                  {badge.name}
                </span>
              </div>
            );
          })}
      </div>
      <p className="mt-4 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-faint">
        {unlocked.length ? "One more milestone tonight?" : "First trade unlocks First Light."}
      </p>
    </div>
  );
}

function GuardCard() {
  return (
    <div className="relative overflow-hidden rounded-[26px] border border-violet/20 bg-[linear-gradient(155deg,rgba(184,168,255,0.13),rgba(215,243,106,0.04))] p-5">
      <div className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-violet/25 blur-[50px]" />
      <div className="relative flex items-center justify-between">
        <span className="kicker !text-[#c9c0ff]">Risk Guard</span>
        <span className="rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-white/70">
          Automatic
        </span>
      </div>
      <div className="relative mt-3 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full border border-violet/25 bg-violet/15 text-[#d6d0ff]">
          <ShieldCheck size={18} />
        </span>
        <div>
          <p className="text-[13px] font-medium text-white">Standing guard</p>
          <p className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-white/45">Drawdown / 24-7</p>
        </div>
      </div>
      <p className="relative mt-3.5 text-[10.5px] leading-relaxed text-white/60">
        Drawdown cuts position size automatically. Every entry must clear a 78.7% win-rate floor and a 1.90× payout floor.
      </p>
      <div className="relative mt-4 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[62%] rounded-full bg-gradient-to-r from-violet to-mint" />
        </div>
        <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-white/40">sizing</span>
      </div>
    </div>
  );
}
