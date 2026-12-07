"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Globe2,
  Sparkles,
} from "lucide-react";
import { useLocalCurrency } from "@/hooks/useLocalCurrency";
import { useCountdown } from "@/hooks/useCountdown";
import { AnimatedMoney } from "@/components/ui/AnimatedMoney";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { FloorPill, GuardPill, LivePill } from "@/components/ui/Pills";
import { PortfolioChart } from "@/components/charts/PortfolioChart";
import { LogoMark } from "@/components/ui/Logo";
import { Sparkline } from "@/components/ui/Sparkline";
import { getBot } from "@/lib/bots";
import { localMoney } from "@/lib/fx";
import { emotionForRun } from "@/lib/emotion";
import type { DashboardData, RunDTO } from "@/lib/types";
import { cn, money } from "@/lib/utils";

type DeckCard =
  | { kind: "portfolio"; key: "portfolio" }
  | { kind: "run"; key: string; run: RunDTO }
  | { kind: "empty"; key: "empty" };

export function LiveCardDeck({ data }: { data: DashboardData }) {
  const reduceMotion = useReducedMotion();
  const dragX = useMotionValue(0);
  const rotateY = useTransform(dragX, [-320, 0, 320], reduceMotion ? [0, 0, 0] : [9, 0, -9]);
  const rotateZ = useTransform(dragX, [-320, 0, 320], reduceMotion ? [0, 0, 0] : [-1.5, 0, 1.5]);
  const dragScale = useTransform(dragX, [-320, 0, 320], reduceMotion ? [1, 1, 1] : [0.985, 1, 0.985]);
  const [index, setIndex] = useState(0);
  const local = useLocalCurrency();

  const activeRuns = useMemo(() => data.runs.filter((run) => run.status === "running"), [data.runs]);
  const cards = useMemo<DeckCard[]>(
    () => [
      { kind: "portfolio", key: "portfolio" },
      ...(activeRuns.length
        ? activeRuns.map((run) => ({ kind: "run" as const, key: run.id, run }))
        : [{ kind: "empty" as const, key: "empty" as const }]),
    ],
    [activeRuns]
  );

  useEffect(() => {
    setIndex((current) => Math.min(current, cards.length - 1));
  }, [cards.length]);

  const go = (delta: number) => {
    setIndex((current) => Math.max(0, Math.min(cards.length - 1, current + delta)));
  };

  return (
    <section aria-label="Live account cards" className="relative">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="display text-[24px] font-semibold leading-none tracking-[-0.04em] text-white sm:text-[28px]">
              Live cards
            </h2>
            <span className="live-dot !size-1.5" />
          </div>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
            {activeRuns.length
              ? `${activeRuns.length} live ${activeRuns.length === 1 ? "bot" : "bots"} · drag or swipe`
              : "Your night desk · drag or swipe"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LocalToggle enabled={local.enabled} onToggle={local.toggleEnabled} />
          <CurrencyPicker
            value={local.currency}
            options={local.options}
            onChange={local.setCurrency}
            source={local.source}
            enabled={local.enabled}
          />
          <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.025] p-1">
            <button
              type="button"
              aria-label="Previous card"
              onClick={() => go(-1)}
              disabled={index === 0}
              className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-white disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              aria-label="Next card"
              onClick={() => go(1)}
              disabled={index === cards.length - 1}
              className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-white/[0.06] hover:text-white disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className="relative -mx-1 px-1 pb-3" style={{ perspective: 1600 }}>
        <motion.div
          className="relative mx-auto h-[436px] w-full max-w-[760px] touch-pan-y select-none sm:h-[458px]"
          style={{
            x: dragX,
            rotateY,
            rotateZ,
            scale: dragScale,
            transformStyle: "preserve-3d",
          }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.08}
          dragDirectionLock
          dragSnapToOrigin
          dragMomentum={false}
          whileDrag={{ cursor: "grabbing" }}
          onDragEnd={(_, info) => {
            if (info.offset.x < -58 || info.velocity.x < -520) go(1);
            else if (info.offset.x > 58 || info.velocity.x > 520) go(-1);
          }}
        >
          {cards.map((card, cardIndex) => {
            const offset = cardIndex - index;
            const distance = Math.abs(offset);
            const visible = distance <= 2;
            return (
              <motion.div
                key={card.key}
                aria-hidden={offset !== 0}
                className="absolute inset-0"
                initial={false}
                animate={{
                  x: offset * 64,
                  z: -distance * 82,
                  rotateY: offset * -11,
                  scale: 1 - distance * 0.035,
                  opacity: visible ? Math.max(0, 1 - distance * 0.24) : 0,
                  filter: offset === 0 ? "blur(0px)" : "blur(1.1px)",
                }}
                transition={{ type: "spring", stiffness: 250, damping: 29, mass: 0.85 }}
                style={{
                  zIndex: 20 - distance,
                  pointerEvents: offset === 0 ? "auto" : "none",
                  transformStyle: "preserve-3d",
                }}
              >
                {card.kind === "portfolio" ? (
                  <PortfolioCard data={data} activeRuns={activeRuns} local={local} />
                ) : card.kind === "run" ? (
                  <RunLiveCard run={card.run} data={data} local={local} />
                ) : (
                  <EmptyLiveCard />
                )}
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-1.5">
          {cards.map((card, cardIndex) => (
            <button
              key={card.key}
              type="button"
              aria-label={`Go to card ${cardIndex + 1}`}
              aria-current={cardIndex === index}
              onClick={() => setIndex(cardIndex)}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                cardIndex === index ? "w-7 bg-mint" : "w-1.5 bg-white/20 hover:bg-white/40"
              )}
            />
          ))}
        </div>
        <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-faint">
          {String(index + 1).padStart(2, "0")} / {String(cards.length).padStart(2, "0")}
        </span>
      </div>
    </section>
  );
}

type LocalCurrencyState = ReturnType<typeof useLocalCurrency>;

function LocalToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label="Show local currency equivalent"
      onClick={onToggle}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border px-3 font-mono text-[8.5px] uppercase tracking-[0.12em] transition-colors",
        enabled
          ? "border-mint/25 bg-mint/[0.06] text-white/80"
          : "border-white/[0.08] bg-white/[0.025] text-faint hover:text-muted"
      )}
    >
      <span
        className={cn(
          "relative h-4 w-7 rounded-full transition-colors",
          enabled ? "bg-mint/30" : "bg-white/10"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-3 rounded-full transition-all duration-200",
            enabled ? "left-3.5 bg-mint" : "left-0.5 bg-white/50"
          )}
        />
      </span>
      Local
    </button>
  );
}

function CurrencyPicker({
  value,
  options,
  onChange,
  source,
  enabled,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  source: LocalCurrencyState["source"];
  enabled: boolean;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex h-9 items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] pl-2.5 pr-7 font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted transition-opacity",
        enabled ? "opacity-100" : "opacity-40"
      )}
      title={
        enabled
          ? source === "live"
            ? "Live FX rates"
            : source === "cache"
              ? "Cached FX rates"
              : "Fallback FX rates"
          : "Turn on Local to change currency"
      }
    >
      <Globe2 size={11} className="text-mint/80" />
      <select
        aria-label="Display currency"
        value={value}
        disabled={!enabled}
        onChange={(event) => onChange(event.target.value)}
        className="appearance-none bg-transparent pr-0.5 text-white outline-none disabled:cursor-not-allowed"
      >
        {options.map((code) => (
          <option key={code} value={code} className="bg-[#0c0e16] text-white">
            {code}
          </option>
        ))}
      </select>
      <ChevronDown size={11} className="pointer-events-none absolute right-2.5 text-faint" />
      <span
        className={cn(
          "absolute right-5 top-1 size-1 rounded-full",
          source === "live" ? "bg-mint" : source === "cache" ? "bg-sky" : "bg-gold"
        )}
      />
    </label>
  );
}

function CardShell({
  accent,
  children,
  className,
}: {
  accent: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative h-full overflow-hidden rounded-[30px] border border-white/[0.11] bg-[#090b12]",
        "shadow-[0_54px_110px_-38px_rgba(0,0,0,0.96),inset_0_1px_0_rgba(255,255,255,0.12)]",
        className
      )}
      style={{ transformStyle: "preserve-3d" }}
    >
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(120% 95% at 84% -12%, ${accent}2e, transparent 56%), radial-gradient(100% 80% at -8% 112%, rgba(184,168,255,0.14), transparent 62%), linear-gradient(160deg, rgba(255,255,255,0.05), rgba(0,0,0,0.24))`,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
          backgroundSize: "54px 54px",
          maskImage: "radial-gradient(ellipse 88% 70% at 72% 0%, #000 0%, transparent 72%)",
          WebkitMaskImage: "radial-gradient(ellipse 88% 70% at 72% 0%, #000 0%, transparent 72%)",
        }}
      />
      <div
        className="absolute -right-16 -top-20 size-60 rounded-full blur-[76px]"
        style={{ background: accent, opacity: 0.14 }}
      />
      <div
        className="absolute inset-x-10 top-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}d9, transparent)` }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.13),transparent_24%,transparent_72%,rgba(255,255,255,0.025))] opacity-70" />
      <div className="relative flex h-full flex-col p-5 sm:p-7" style={{ transform: "translateZ(34px)" }}>
        {children}
      </div>
      <div className="pointer-events-none absolute inset-0 rounded-[30px] ring-1 ring-inset ring-white/[0.04]" />
    </div>
  );
}

function PortfolioCard({
  data,
  activeRuns,
  local,
}: {
  data: DashboardData;
  activeRuns: RunDTO[];
  local: LocalCurrencyState;
}) {
  const activeDeriv = data.deriv.accounts.find((account) => account.accountId === data.deriv.activeAccountId);
  const isDeriv = data.dataSource === "deriv";
  const currency = (isDeriv ? activeDeriv?.currency : data.account?.currency) ?? "USD";
  const chartValues = data.equity.length > 1 ? data.equity.map((point) => point.v) : [data.stats.balance, data.stats.balance];
  const localBalance = local.convert(data.stats.balance, currency);
  const roi = data.stats.startingBalance ? (data.stats.totalPnl / data.stats.startingBalance) * 100 : 0;

  return (
    <CardShell accent="#d7f36a">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="kicker flex items-center gap-2">
            <span className="live-dot !size-1.5" />
            {isDeriv ? `Deriv ${activeDeriv?.accountType ?? "demo"} portfolio` : "Practice portfolio"}
          </p>
          <p className="mt-2 font-mono text-[8.5px] uppercase tracking-[0.14em] text-faint">
            {currency} · {activeRuns.length} of 5 slots live
          </p>
        </div>
        <span className="grid size-9 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.035]">
          <LogoMark size={24} />
        </span>
      </div>

      <div className="mt-5">
        <AnimatedMoney
          value={data.stats.balance}
          currency={currency}
          className="num block text-[48px] font-semibold leading-[0.9] tracking-[-0.065em] text-white sm:text-[66px]"
        />
        {local.enabled && localBalance !== null ? (
          <LocalEquivalent value={localBalance} currency={local.currency} />
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[9px] font-medium",
            data.stats.todayPnl >= 0
              ? "border-mint/20 bg-mint/[0.08] text-mint"
              : "border-rose/20 bg-rose/[0.08] text-rose"
          )}
        >
          {data.stats.todayPnl >= 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
          {money(data.stats.todayPnl, currency, true)} today
        </span>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 font-mono text-[9px] text-faint">
          all-time {money(data.stats.totalPnl, currency, true)} · {roi >= 0 ? "+" : ""}
          {roi.toFixed(1)}%
        </span>
      </div>

      <div className="relative mt-3 min-h-[78px] flex-1">
        <PortfolioChart data={chartValues} height={96} showLabels={false} className="h-full" />
        {data.equity.length < 2 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="rounded-full border border-white/10 bg-[#0c0e16]/80 px-3 py-1.5 text-[10px] text-muted backdrop-blur">
              Your curve starts with your first bot
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.08] pt-3">
        <Metric label="Active" value={`${activeRuns.length}/5`} />
        <Metric label="Win rate" value={`${data.stats.winRate.toFixed(0)}%`} tone="mint" />
        <Metric label="Trades" value={`${data.stats.todayTrades}`} />
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Link href="/app/bots" className="btn btn-primary h-10 flex-1 px-4 text-[11.5px]">
          <Sparkles size={14} /> Wake a bot
        </Link>
        <Link href="/app/activity" className="btn btn-ghost h-10 px-4 text-[11.5px]">
          Night log <ArrowRight size={13} />
        </Link>
      </div>
    </CardShell>
  );
}

function RunLiveCard({
  run,
  data,
  local,
}: {
  run: RunDTO;
  data: DashboardData;
  local: LocalCurrencyState;
}) {
  const nextIn = useCountdown(run.nextTradeIn);
  const closesIn = useCountdown(run.openTrade?.closesIn ?? 0);
  const bot = getBot(run.botSlug);
  if (!bot) return null;

  const linkedAccount = data.deriv.accounts.find((account) => account.accountId === run.derivAccountId);
  const currency = linkedAccount?.currency ?? data.account?.currency ?? "USD";
  const localPnl = local.convert(run.pnl, currency);
  const positive = run.pnl >= 0;
  const equity = run.equity.length > 1 ? run.equity.map((point) => point.v) : [0, 0.001];
  const running = run.status === "running";
  const emotion = emotionForRun(run);

  return (
    <CardShell accent={bot.accent}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <BotGlyph bot={bot} size={58} emotion={emotion} active={running} />
          <div className="min-w-0">
            <p className="kicker flex items-center gap-2">
              <span className="live-dot !size-1.5" /> Live bot
              <span className="text-faint/70">
                · {run.executionMode === "deriv" ? `Deriv ${run.derivAccountType ?? "demo"}` : "Practice"}
              </span>
            </p>
            <h3 className="display mt-1 truncate text-[27px] font-semibold leading-none tracking-[-0.045em] text-white">
              {bot.name}
            </h3>
            <p className="mt-1.5 truncate font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
              {run.marketLabel || bot.symbolLabel} / {run.minPayout.toFixed(2)}× floor
            </p>
          </div>
        </div>
        <Link
          href={`/app/bots/${bot.slug}`}
          aria-label={`Open ${bot.name}`}
          className="grid size-9 shrink-0 place-items-center rounded-full border border-white/[0.09] bg-white/[0.035] text-muted transition-colors hover:border-white/20 hover:text-white"
        >
          <ArrowUpRight size={15} />
        </Link>
      </div>

      <div className="mt-5">
        <p className="kicker">Session P&amp;L</p>
        <AnimatedMoney
          value={run.pnl}
          currency={currency}
          signed
          className={cn(
            "num mt-1 block text-[46px] font-semibold leading-[0.9] tracking-[-0.065em] sm:text-[56px]",
            positive ? "text-white" : "text-rose"
          )}
        />
        {local.enabled && localPnl !== null ? (
          <LocalEquivalent value={localPnl} currency={local.currency} signed tone={positive ? "mint" : "rose"} />
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Metric label="Win rate" value={`${run.winRate.toFixed(0)}%`} tone={positive ? "mint" : "rose"} />
        <Metric label="Trades" value={`${run.trades}`} />
        <Metric label="Stake" value={money(run.stake, currency)} />
      </div>

      <div className="relative mt-3 min-h-[64px] flex-1">
        <Sparkline
          data={equity}
          height={76}
          color={positive ? bot.accent : "#ff7189"}
          strokeWidth={2}
          showDot
          className="h-full"
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <LivePill running={running} />
          <GuardPill level={run.riskLevel} paused={run.guard.paused} label={run.guard.label} />
          <FloorPill pct={bot.winRateFloor} />
        </div>
        <span className="flex shrink-0 items-center gap-1 font-mono text-[8px] uppercase tracking-[0.08em] text-faint">
          <Clock3 size={10} />
          {running ? (run.openTrade ? `${closesIn}s left` : `${nextIn}s next`) : "Paused"}
        </span>
      </div>
    </CardShell>
  );
}

function EmptyLiveCard() {
  return (
    <CardShell accent="#9db8ff">
      <div className="flex h-full flex-col items-center justify-center text-center">
        <div className="flex -space-x-3">
          {["aurora", "zen", "pulse"].map((slug, index) => {
            const bot = getBot(slug);
            if (!bot) return null;
            return (
              <span key={slug} style={{ zIndex: 3 - index }} className="relative">
                <BotGlyph bot={bot} size={52} className="ring-4 ring-[#090b12]" dim={index > 0} />
              </span>
            );
          })}
        </div>
        <p className="kicker mt-6">Your night shift is waiting</p>
        <h3 className="display mt-2 max-w-xs text-[31px] font-semibold leading-[0.98] tracking-[-0.045em] text-white">
          Put money to work while you sleep.
        </h3>
        <p className="mt-3 max-w-[280px] text-[12px] leading-relaxed text-muted">
          Five ready-made bots. Automatic risk cuts. Start in demo, connect Deriv when you are ready.
        </p>
        <Link href="/app/bots/aurora/configure" className="btn btn-primary mt-5 h-11 px-5 text-[12px]">
          <Sparkles size={14} /> Start Aurora
        </Link>
        <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.14em] text-faint">No card required · demo first</p>
      </div>
    </CardShell>
  );
}

function LocalEquivalent({
  value,
  currency,
  signed = false,
  tone,
}: {
  value: number;
  currency: string;
  signed?: boolean;
  tone?: "mint" | "rose";
}) {
  return (
    <p
      data-local-equivalent
      className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint/70"
    >
      <span className="text-faint/60">≈</span>
      <span
        className={cn(
          "text-[14px] font-medium tracking-[-0.02em]",
          tone === "rose" ? "text-rose/65" : tone === "mint" ? "text-mint/65" : "text-white/50"
        )}
      >
        {localMoney(value, currency, signed)}
      </span>
    </p>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "mint" | "rose";
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-2.5 py-2">
      <p className="font-mono text-[7.5px] uppercase tracking-[0.12em] text-faint">{label}</p>
      <p className={cn("num mt-1 text-[13px] font-medium", tone === "mint" ? "text-mint" : tone === "rose" ? "text-rose" : "text-white")}>
        {value}
      </p>
    </div>
  );
}
