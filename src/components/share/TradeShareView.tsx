"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Gauge,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { ShareCandles } from "./ShareCandles";
import { ShareButtons } from "./ShareButtons";
import { shareReference } from "@/lib/share-reference";
import type { SharedTrade } from "@/lib/share-types";
import { cn, money } from "@/lib/utils";

const EASE = [0.22, 1, 0.36, 1] as const;

function timeOf(ms: number) {
  return new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function dateOf(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function Legend({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <div className="min-w-0">
        <p className="font-mono text-[8px] uppercase tracking-[0.13em] text-faint">{label}</p>
        <p className="num mt-0.5 truncate text-[11.5px] text-white">{value}</p>
      </div>
    </div>
  );
}

export function TradeShareView({ trade }: { trade: SharedTrade }) {
  const reduce = useReducedMotion();
  const win = trade.outcome === "win";
  const accent = trade.bot?.accent ?? "#d7f36a";
  const decimals = trade.chart.decimals;
  const price = (value: number) =>
    value.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  const duration = trade.durationSec < 60 ? `${trade.durationSec}s` : `${Math.round(trade.durationSec / 60)}m`;
  const reference = trade.reference || shareReference(trade.token);
  const settledAt = new Date(trade.closedAt).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const returnLabel = `${trade.returnPct >= 0 ? "+" : ""}${trade.returnPct.toFixed(1)}%`;
  const shareText = win
    ? `${trade.botName} turned ${money(trade.stake)} into ${money(trade.stake + trade.pnl)} (+${money(trade.pnl)}) on ${trade.marketLabel} in ${duration}. See the candle replay on Somnia.`
    : `${trade.botName} closed a ${trade.marketLabel} trade in ${duration}. See the candle replay on Somnia.`;

  const rise = (delay: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.72, delay: reduce ? 0 : delay, ease: EASE },
  });

  return (
    <main className="relative min-h-dvh overflow-hidden px-4 pb-14 pt-[calc(var(--safe-top)+18px)] sm:px-6 sm:pt-8">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px]"
        style={{
          background: `radial-gradient(70% 60% at 50% 0%, ${accent}16, transparent 70%), radial-gradient(45% 40% at 88% 16%, rgba(184,168,255,0.08), transparent 70%)`,
        }}
      />
      <div className="mx-auto max-w-[1040px]">
        <motion.header {...rise(0)} className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <LogoMark size={30} />
            <Wordmark />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.05] px-2.5 py-1.5 font-mono text-[8.5px] uppercase tracking-[0.13em] text-mint">
            <ShieldCheck size={10} />
            Verified result
          </span>
        </motion.header>

        <motion.section {...rise(0.06)} className="mx-auto mt-10 max-w-[780px] text-center sm:mt-14">
          <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5">
            <span className={cn("h-1.5 w-1.5 rounded-full", win ? "bg-mint" : "bg-rose")} />
            <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted">
              {trade.sourceLabel} · {dateOf(trade.closedAt)}
            </span>
          </div>

          {trade.bot ? (
            <div className="mt-6 flex justify-center">
              <BotGlyph bot={trade.bot} size={66} emotion={win ? "won" : "lost"} />
            </div>
          ) : null}

          <h1 className="display mt-5 text-[46px] leading-[0.95] tracking-[-0.055em] text-white sm:text-[72px]">
            {win ? "This trade paid" : "This trade closed"}
            <span className={cn("mt-1 block", win ? "gradient-mint" : "text-rose")}>
              {money(trade.pnl, "USD", true)}
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-[560px] text-[13px] leading-relaxed text-muted sm:text-[14px]">
            <span className="text-white/85">{trade.botName}</span> closed a {trade.contractLabel} contract on{" "}
            <span className="text-white/85">{trade.marketLabel}</span> in {duration}. Entry {price(trade.entryPrice)} → exit{" "}
            {price(trade.exitPrice)}.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold",
                win ? "bg-mint/10 text-mint" : "bg-rose/10 text-rose"
              )}
            >
              {win ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
              {returnLabel} on stake
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] text-muted">
              <Clock3 size={11} className="text-faint" />
              {duration} contract
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] text-muted">
              <Gauge size={11} className="text-faint" />
              {trade.signalQuality}/100 signal
            </span>
          </div>

          <div className="mx-auto mt-7 grid max-w-[680px] grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.055] sm:grid-cols-4">
            {[
              ["Trade ref", reference],
              ["Source", trade.sourceLabel],
              ["Contract", trade.contractLabel],
              ["Settled", settledAt],
            ].map(([label, value]) => (
              <div key={label} className="bg-[#090d0a] px-3 py-2.5 text-left">
                <p className="font-mono text-[7.5px] uppercase tracking-[0.14em] text-faint">{label}</p>
                <p className="num mt-1 truncate text-[10.5px] text-white">{value}</p>
              </div>
            ))}
          </div>
        </motion.section>

        <div className="mt-9 grid gap-4 lg:grid-cols-[1.45fr_0.9fr]">
          <motion.section {...rise(0.14)} className="stage relative overflow-hidden p-3 sm:p-4">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-52"
              style={{ background: `radial-gradient(80% 100% at 70% 0%, ${accent}14, transparent 72%)` }}
            />
            <div className="relative flex items-start justify-between gap-3 px-1 pt-1">
              <div>
                <p className="kicker">Candle replay</p>
                <h2 className="display mt-1 text-[20px] tracking-[-0.03em] text-white">{trade.marketLabel}</h2>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
                  {trade.symbol} · {trade.durationSec}s
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold",
                  trade.direction === "down" || trade.direction === "fall"
                    ? "border-rose/25 bg-rose/10 text-rose"
                    : "border-mint/25 bg-mint/10 text-mint"
                )}
              >
                {trade.direction === "down" || trade.direction === "fall" ? (
                  <ArrowDownRight size={11} />
                ) : (
                  <ArrowUpRight size={11} />
                )}
                {trade.directionLabel}
              </span>
            </div>

            <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/[0.055] bg-black/15 px-1 py-1">
              <ShareCandles chart={trade.chart} accent={accent} win={win} height={330} />
            </div>

            <p className="relative mt-2 px-1 text-[9px] leading-relaxed text-faint">
              Replay reconstructed from the trade&apos;s entry and exit ticks.
            </p>
            <div className="relative mt-3 grid grid-cols-2 gap-3 border-t border-white/[0.07] px-1 pt-3 sm:grid-cols-4">
              <Legend label="Entry" value={price(trade.entryPrice)} color="#d7f36a" />
              <Legend label="Exit" value={price(trade.exitPrice)} color={win ? "#d7f36a" : "#ff7189"} />
              <Legend label="P&L" value={money(trade.pnl, "USD", true)} color={win ? "#d7f36a" : "#ff7189"} />
              <Legend label="Closed" value={timeOf(trade.closedAt)} color="rgba(255,255,255,0.55)" />
            </div>

            {trade.barcodeDataUrl ? (
              <div className="relative mt-3 rounded-2xl bg-white p-3">
                <div className="flex items-end justify-between gap-3 px-1">
                  <div className="min-w-0">
                    <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-black/45">Scan to open</p>
                    <p className="mt-0.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-black">{reference}</p>
                  </div>
                  <p className="truncate font-mono text-[8px] text-black/45">{trade.shortUrl.replace(/^https?:\/\//, "")}</p>
                </div>
                {/* Data URLs cannot use the Next image optimizer. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={trade.barcodeDataUrl}
                  alt={`Scannable barcode for ${trade.shortUrl}`}
                  className="mt-2 h-auto w-full rounded-sm"
                />
              </div>
            ) : null}
          </motion.section>

          <div className="space-y-4">
            <motion.section {...rise(0.2)} className="card p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {trade.bot ? <BotGlyph bot={trade.bot} size={40} emotion={win ? "won" : "lost"} /> : null}
                  <div>
                    <p className="text-[13px] font-semibold text-white">{trade.botName}</p>
                    <p className="mt-0.5 text-[10.5px] text-faint">{trade.bot?.strategy ?? "Automated strategy"}</p>
                  </div>
                </div>
                <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
                  {trade.contractLabel}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  ["Stake", money(trade.stake)],
                  ["Return", returnLabel],
                  ["Entry", price(trade.entryPrice)],
                  ["Exit", price(trade.exitPrice)],
                  ["Duration", duration],
                  ["Payout", trade.expectedPayout ? `${trade.expectedPayout.toFixed(2)}×` : "—"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                    <p className="font-mono text-[8px] uppercase tracking-[0.11em] text-faint">{label}</p>
                    <p className="num mt-1 truncate text-[12px] font-medium text-white">{value}</p>
                  </div>
                ))}
              </div>
            </motion.section>

            <motion.section
              {...rise(0.26)}
              className="relative overflow-hidden rounded-[26px] border p-5 sm:p-6"
              style={{
                borderColor: `${accent}33`,
                background: `radial-gradient(120% 100% at 100% 0%, ${accent}18, transparent 58%), linear-gradient(165deg, rgba(255,255,255,0.055), rgba(0,0,0,0.12)), rgba(12,14,21,0.82)`,
              }}
            >
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
                <Zap size={12} />
                Your night shift
              </div>
              <h2 className="display mt-2 text-[28px] leading-[1.02] tracking-[-0.045em] text-white">
                Let your money work while you sleep.
              </h2>
              <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
                Five ready-made bots. Automatic risk cuts. Start in demo, connect Deriv only when you are ready.
              </p>
              <ul className="mt-4 space-y-2 text-[11.5px] text-white/75">
                {["No card required", "Run up to 5 bots", "Demo first, live when ready"].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="grid h-4 w-4 place-items-center rounded-full bg-mint/10 text-mint">
                      <Check size={10} />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href={`/signup?ref=share&trade=${encodeURIComponent(trade.token)}${trade.bot ? `&bot=${encodeURIComponent(trade.bot.slug)}` : ""}`}
                className="btn btn-primary mt-5 h-12 w-full text-[12.5px]"
              >
                Create free account
                <ArrowUpRight size={15} />
              </Link>
              <Link href="/" className="mt-3 flex items-center justify-center gap-1 text-[11px] text-muted transition-colors hover:text-white">
                See how Somnia works
                <ChevronRight size={12} />
              </Link>
            </motion.section>
          </div>
        </div>

        <motion.div {...rise(0.32)} className="card mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[12px] font-medium text-white">Share this result</p>
            <p className="mt-0.5 text-[10.5px] text-faint">Send it to WhatsApp, X, Telegram, or copy the link.</p>
          </div>
          <ShareButtons sharePath={trade.sharePath} text={shareText} compact />
        </motion.div>

        <motion.footer {...rise(0.38)} className="mx-auto mt-7 max-w-[780px]">
          <p className="flex items-start justify-center gap-2 text-center text-[10px] leading-relaxed text-faint">
            <ShieldCheck size={12} className="mt-0.5 shrink-0" />
            <span>
              {trade.isReal
                ? "This trade was executed on Deriv. Past performance does not predict future results. Somnia is not financial advice."
                : "This result is from a demo or simulated account. No real money was traded. Trading involves risk and past performance does not predict future results."}
            </span>
          </p>
        </motion.footer>
      </div>
    </main>
  );
}
