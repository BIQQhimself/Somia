"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, ChevronRight, ShieldCheck, Sparkles } from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { RiskBadge, Chip, FloorPill } from "@/components/ui/Pills";
import { BOTS, type BotDefinition, type RiskTier } from "@/lib/bots";
import { cn, money } from "@/lib/utils";

const FILTERS: Array<"All" | RiskTier> = ["All", "Conservative", "Balanced", "Bold"];

export default function BotsPage() {
  const { data } = useAppData();
  const router = useRouter();
  const [filter, setFilter] = useState<"All" | RiskTier>("All");
  if (!data) return null;

  const activeRuns = data.runs.filter((run) => run.status === "running");
  const filtered = filter === "All" ? BOTS : BOTS.filter((bot) => bot.risk === filter);
  const maxBots = data.platform.maxBots;
  const limitReached = activeRuns.length >= maxBots;
  const isDeriv = data.dataSource === "deriv";
  const activeDeriv = data.deriv.accounts.find((item) => item.accountId === data.deriv.activeAccountId);
  const currency = activeDeriv?.currency ?? "USD";

  return (
    <div className="space-y-9">
      <header className="grid gap-7 border-b border-white/[0.07] pb-8 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="kicker mb-3">The roster / five specialists</p>
          <h1 className="display text-[36px] leading-[0.94] text-white sm:text-[54px]">
            Five specialists.
            <br />
            <span className="serif-accent text-[1.08em] text-mint-soft">One switch.</span>
          </h1>
          <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-muted">
            One shared engine. Every entry pays at least 1.90× and models at least 78.7%.
          </p>
        </div>
        <div className="flex items-end gap-5">
          <div>
            <p className="kicker">Your slots</p>
            <p className="num mt-1 text-[34px] font-medium leading-none text-white">
              {activeRuns.length}
              <span className="ml-1 font-mono text-[11px] text-faint">/ {maxBots}</span>
            </p>
          </div>
          <div className="flex gap-1.5 pb-1">
            {Array.from({ length: maxBots }).map((_, index) => (
              <span
                key={index}
                className={cn(
                  "h-10 w-1.5 rounded-full",
                  index < activeRuns.length ? "bg-mint shadow-[0_0_14px_rgba(215,243,106,0.5)]" : "bg-white/10"
                )}
              />
            ))}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((item) => (
          <Chip key={item} active={filter === item} onClick={() => setFilter(item)} className="px-2.5 sm:px-3.5">
            {item}
          </Chip>
        ))}
        <span className="ml-auto hidden font-mono text-[9px] uppercase tracking-[0.12em] text-faint sm:block">
          {filtered.length} in view
        </span>
      </div>

      <div className="border-t border-white/[0.07]">
        {filtered.map((bot) => {
          const run = data.runs.find((item) => item.botSlug === bot.slug && item.status === "running");
          return (
            <BotRow
              key={bot.slug}
              bot={bot}
              index={BOTS.findIndex((item) => item.slug === bot.slug)}
              run={run}
              currency={currency}
              limitReached={limitReached}
              onStart={() => router.push(`/app/bots/${bot.slug}/configure`)}
            />
          );
        })}
      </div>

      <div className="grid gap-5 border-y border-white/[0.07] py-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
        <span className="grid size-11 place-items-center rounded-full border border-mint/20 bg-mint/[0.08] text-mint">
          <ShieldCheck size={19} />
        </span>
        <div>
          <p className="text-[13px] font-medium text-white">Every bot ships with Risk Guard</p>
          <p className="mt-1 max-w-xl text-[11.5px] leading-relaxed text-muted">
            Position size shrinks automatically in drawdown. You get a notification.
          </p>
        </div>
        <Link href="/app/profile" className="btn btn-ghost h-9 px-4 text-[12px]">
          How it works <ChevronRight size={13} />
        </Link>
      </div>

      <p className="mx-auto max-w-2xl text-center text-[10px] leading-relaxed text-faint">
        {isDeriv
          ? `Deriv ${activeDeriv?.accountType ?? "demo"} execution. Real trading stays gated. Trading involves risk.`
          : "Practice results are simulated. Real trading stays gated. Trading involves risk."}
      </p>

    </div>
  );
}

function BotRow({
  bot,
  index,
  run,
  currency,
  limitReached,
  onStart,
}: {
  bot: BotDefinition;
  index: number;
  run?: { pnl: number };
  currency: string;
  limitReached: boolean;
  onStart: () => void;
}) {
  const featured = bot.recommended;
  return (
    <article
      className={cn(
        "roster-row group relative grid gap-5 border-b border-white/[0.07] py-6 pl-0 pr-1 sm:py-7 lg:grid-cols-[52px_1.1fr_1.5fr_190px] lg:items-center lg:gap-7 lg:pl-2"
      )}
    >
      <div className="flex items-center justify-between lg:block">
        <span className="index-num text-[11px]">0{index + 1}</span>
        {featured ? (
          <span className="inline-flex whitespace-nowrap rounded-full border border-mint/25 bg-mint/[0.07] px-2 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.1em] text-mint lg:mt-3 lg:block lg:w-fit">
            start here
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-4">
        <BotGlyph bot={bot} size={featured ? 72 : 62} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="display text-[23px] font-semibold leading-none text-white sm:text-[27px]">{bot.name}</h2>
            <RiskBadge risk={bot.risk} />
          </div>
          <p className="mt-2 font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
            {bot.strategy} / {bot.symbolLabel}
          </p>
        </div>
      </div>

      <div className="min-w-0 lg:pr-6">
        <p className="line-clamp-2 max-w-xl text-[12px] leading-relaxed text-[#b2b5aa]">{bot.description}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          <FloorPill pct={bot.winRateFloor} className="!py-0.5" />
          {bot.highlights.map((highlight) => (
            <span key={highlight} className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.06em] text-faint">
              <span className="size-1 rounded-full bg-mint/60" /> {highlight}
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-4 lg:flex-col lg:items-end lg:border-0 lg:pt-0">
        <div className="flex gap-5 lg:text-right">
          <div>
            <p className="num text-[17px] font-medium text-white">+{bot.modeled30d}%</p>
            <p className="font-mono text-[7.5px] uppercase tracking-[0.1em] text-faint">30d model</p>
          </div>
          <div>
            <p className="num text-[17px] font-medium text-white">{bot.modeledWinRate}%</p>
            <p className="font-mono text-[7.5px] uppercase tracking-[0.1em] text-faint">win model</p>
          </div>
        </div>
        {run ? (
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-mint">
              <span className="live-dot !size-1.5" /> {money(run.pnl, currency, true)}
            </span>
            <Link href={`/app/bots/${bot.slug}`} className="btn btn-ghost h-9 px-4 text-[11.5px]">
              Open <ChevronRight size={13} />
            </Link>
          </div>
        ) : (
          <button
            onClick={onStart}
            disabled={limitReached}
            className="btn btn-primary h-9 px-4 text-[11.5px] disabled:opacity-40"
          >
            <Sparkles size={13} /> {limitReached ? "Slots full" : "Start"}
          </button>
        )}
      </div>

      <ArrowUpRight
        size={18}
        className="pointer-events-none absolute right-0 top-8 hidden text-faint opacity-0 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100 lg:block"
      />
    </article>
  );
}
