"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, ShieldCheck, Sparkles } from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { RiskBadge, Chip } from "@/components/ui/Pills";
import { StartBotSheet } from "@/components/bots/StartBotSheet";
import { BOTS, MAX_ACTIVE_BOTS, type BotDefinition, type RiskTier } from "@/lib/bots";
import { cn, money } from "@/lib/utils";

const FILTERS: Array<"All" | RiskTier> = ["All", "Conservative", "Balanced", "Bold"];

export default function BotsPage() {
  const { data } = useAppData();
  const [filter, setFilter] = useState<"All" | RiskTier>("All");
  const [sheetBot, setSheetBot] = useState<BotDefinition | null>(null);
  if (!data) return null;

  const activeRuns = data.runs.filter((run) => run.status === "running");
  const filtered = filter === "All" ? BOTS : BOTS.filter((bot) => bot.risk === filter);
  const limitReached = activeRuns.length >= MAX_ACTIVE_BOTS;

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker mb-2.5">The lineup</p>
          <h1 className="display text-[30px] leading-[1.04] text-white sm:text-[38px]">
            Five specialists.{" "}
            <span className="serif-accent text-[1.1em] text-mint-soft">One switch.</span>
          </h1>
          <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-muted">
            Each bot has one job, a personality and an automatic safety net. Start with Aurora — she is
            the gentlest.
          </p>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3">
          <div>
            <p className="kicker !text-[9px]">Your slots</p>
            <p className="num mt-0.5 text-[16px] font-semibold text-white">
              {activeRuns.length}
              <span className="text-[11px] font-normal text-faint"> / {MAX_ACTIVE_BOTS} running</span>
            </p>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: MAX_ACTIVE_BOTS }).map((_, index) => (
              <span
                key={index}
                className={cn(
                  "h-6 w-1.5 rounded-full",
                  index < activeRuns.length ? "bg-mint" : "bg-white/10"
                )}
              />
            ))}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((item) => (
          <Chip
            key={item}
            active={filter === item}
            onClick={() => setFilter(item)}
            className="px-2.5 sm:px-3.5"
          >
            {item}
          </Chip>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {filtered.map((bot) => {
          const run = data.runs.find((item) => item.botSlug === bot.slug && item.status === "running");
          return (
            <div key={bot.slug} className="card relative overflow-hidden p-5 sm:p-6">
              <div
                className="pointer-events-none absolute -right-16 -top-20 size-48 rounded-full blur-[60px] opacity-40"
                style={{ background: `radial-gradient(circle, ${bot.accent}, transparent 68%)` }}
              />
              <div className="relative flex items-start gap-3.5">
                <BotGlyph bot={bot} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                    <h2 className="text-[18px] font-semibold tracking-[-0.03em] text-white">
                      {bot.name}
                    </h2>
                    <RiskBadge risk={bot.risk} />
                  </div>
                  <p className="mt-1 text-[11.5px] text-muted">
                    {bot.symbolLabel} · {bot.strategy}
                  </p>
                  {bot.recommended ? (
                    <span className="mt-1.5 inline-flex whitespace-nowrap rounded-full border border-mint/25 bg-mint/[0.08] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.1em] text-mint">
                      Start here
                    </span>
                  ) : null}
                </div>
              </div>

              <p className="relative mt-4 text-[12.5px] leading-relaxed text-[#aeb6c4]">
                {bot.description}
              </p>

              <div className="relative mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-faint">30-day model</p>
                  <p className="num mt-1 text-[13.5px] font-semibold" style={{ color: bot.accent }}>
                    +{bot.modeled30d}%
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-faint">win rate</p>
                  <p className="num mt-1 text-[13.5px] font-semibold text-white">
                    {bot.modeledWinRate}%
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-faint">worst dip</p>
                  <p className="num mt-1 text-[13.5px] font-semibold text-white">
                    {bot.modeledDrawdown}%
                  </p>
                </div>
              </div>

              <div className="relative mt-4 flex items-center justify-between gap-3">
                {run ? (
                  <>
                    <span className="flex items-center gap-2 text-[11.5px] text-mint">
                      <span className="live-dot !size-1.5" /> Running · {money(run.pnl, "USD", true)}
                    </span>
                    <Link
                      href={`/app/bots/${bot.slug}`}
                      className="btn btn-ghost h-9 px-4 text-[12px]"
                    >
                      Open <ChevronRight size={13} />
                    </Link>
                  </>
                ) : (
                  <>
                    <span className="flex items-center gap-1.5 text-[11px] text-faint">
                      <ShieldCheck size={12} /> {bot.idealFor}
                    </span>
                    <button
                      onClick={() => setSheetBot(bot)}
                      disabled={limitReached}
                      className="btn btn-primary h-9 px-4 text-[12px] disabled:opacity-40"
                    >
                      <Sparkles size={13} /> {limitReached ? "Slots full" : "Start"}
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-mint/20 bg-mint/[0.08] text-mint">
          <ShieldCheck size={18} />
        </span>
        <div className="flex-1">
          <p className="text-[13px] font-medium text-white">Every bot ships with Risk Guard</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Position size shrinks automatically when a bot is in drawdown. You get a notification — and
            the guard steps in before you have to.
          </p>
        </div>
        <Link href="/app/profile" className="btn btn-ghost h-9 shrink-0 px-4 text-[12px]">
          How it works <ChevronRight size={13} />
        </Link>
      </div>

      <p className="mx-auto max-w-xl text-center text-[10px] leading-relaxed text-faint">
        Modeled performance uses Deriv market data. Live results differ. Past or modeled results do
        not predict future performance. Trading involves risk.
      </p>

      <StartBotSheet bot={sheetBot} open={Boolean(sheetBot)} onClose={() => setSheetBot(null)} />
    </div>
  );
}
