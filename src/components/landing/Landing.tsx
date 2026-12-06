"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Check,
  ChevronRight,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  WifiOff,
  Zap,
} from "lucide-react";
import { Logo, LogoMark, Wordmark } from "@/components/ui/Logo";
import { Sparkline } from "@/components/ui/Sparkline";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { RiskBadge } from "@/components/ui/Pills";
import { BOTS, getBot } from "@/lib/bots";

function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function Landing({ authed }: { authed: boolean }) {
  const ctaHref = authed ? "/app" : "/signup";

  return (
    <div className="relative overflow-x-clip">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px] overflow-hidden">
        <div
          className="absolute -top-64 left-1/2 size-[900px] -translate-x-1/2 rounded-full blur-[130px]"
          style={{ background: "radial-gradient(circle, rgba(215,243,106,0.13), transparent 62%)" }}
        />
        <div
          className="absolute -right-40 top-40 size-[520px] rounded-full blur-[120px]"
          style={{ background: "radial-gradient(circle, rgba(184,168,255,0.15), transparent 66%)" }}
        />
      </div>

      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.05] bg-[#06070b]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between px-5 lg:px-8">
          <Link href="/">
            <Logo size={30} />
          </Link>
          <nav className="hidden items-center gap-7 text-[12.5px] text-muted md:flex">
            <a href="#lineup" className="transition-colors hover:text-white">
              The lineup
            </a>
            <a href="#guard" className="transition-colors hover:text-white">
              Risk Guard
            </a>
            <a href="#pocket" className="transition-colors hover:text-white">
              On iPhone
            </a>
          </nav>
          <div className="flex items-center gap-2">
            {authed ? (
              <Link href="/app" className="btn btn-primary h-9 px-4 text-[12px]">
                Open app <ArrowRight size={13} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="px-2 text-[12px] text-muted hover:text-white sm:px-3 sm:text-[12.5px]">
                  Sign in
                </Link>
                <Link href="/signup" className="btn btn-primary h-9 px-4 text-[12px]">
                  Start free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-5 pt-[112px] lg:px-8 lg:pt-[140px]">
        <section className="grid items-center gap-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8">
          <div>
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#b7bfcc]"
            >
              <span className="live-dot !size-1.5" />
              Deriv-powered · fully automated
            </motion.span>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.06 }}
              className="display mt-6 text-[50px] leading-[0.96] tracking-[-0.05em] text-white sm:text-[60px] lg:text-[64px]"
            >
              Your money works
              <br />
              the <span className="serif-accent pr-1 text-mint-soft">night shift.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.16 }}
              className="mt-6 max-w-[470px] text-[15px] leading-relaxed text-[#a3abba] sm:text-[16.5px]"
            >
              Five hand-tuned trading bots watch Deriv&apos;s synthetic markets around the clock — so
              you can close the app, go to sleep, and wake up to the details.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.24 }}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Link href={ctaHref} className="btn btn-primary h-[54px] px-7 text-[14.5px]">
                <Sparkles size={17} /> Start your night shift
              </Link>
              <a href="#lineup" className="btn btn-ghost h-[54px] px-6 text-[14px]">
                Meet the bots <ChevronRight size={15} />
              </a>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.38 }}
              className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-faint"
            >
              {["No card required", "Demo in one tap", "Stop anytime"].map((item) => (
                <span key={item} className="flex items-center gap-1.5">
                  <Check size={12} className="text-mint/80" /> {item}
                </span>
              ))}
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 40, rotate: 2 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: 1, delay: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
            className="relative mx-auto w-full max-w-[420px]"
          >
            <div className="pointer-events-none absolute -inset-10 rounded-full bg-mint/[0.06] blur-3xl" />
            <PhonePreview />

            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ repeat: Infinity, duration: 5, ease: "easeInOut" }}
              className="absolute -left-2 -top-3 z-20 w-[206px] rounded-2xl border border-white/10 bg-[#0f1118]/95 p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:-left-6 sm:-top-5"
            >
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-xl bg-mint/10 text-mint">
                  <TrendingUp size={14} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[10.5px] font-medium text-white">Aurora closed a win</p>
                  <p className="text-[9.5px] text-mint">+$1.88 · while you slept</p>
                </div>
              </div>
            </motion.div>

            <motion.div
              animate={{ y: [0, 8, 0] }}
              transition={{ repeat: Infinity, duration: 6, ease: "easeInOut", delay: 0.6 }}
              className="absolute -bottom-2 -right-2 z-20 flex items-center gap-2.5 rounded-2xl border border-violet/25 bg-[#121321]/95 px-3.5 py-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:-right-6"
            >
              <span className="grid size-8 place-items-center rounded-xl bg-violet/15 text-[#c4baff]">
                <ShieldCheck size={14} />
              </span>
              <div>
                <p className="text-[10.5px] font-medium text-white">Risk Guard engaged</p>
                <p className="text-[9.5px] text-white/45">Sizing cut to 40%</p>
              </div>
            </motion.div>
          </motion.div>
        </section>

        <Reveal delay={0.05}>
          <div className="mt-20 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.05] sm:mt-24 sm:grid-cols-4">
            {[
              ["5", "specialist bots"],
              ["24/7", "market coverage"],
              ["55%", "max auto size cut"],
              ["1 tap", "to start or stop"],
            ].map(([value, label]) => (
              <div key={label} className="bg-[#070a0e] px-5 py-5 text-center">
                <p className="num text-[22px] font-semibold text-white">{value}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.13em] text-faint">{label}</p>
              </div>
            ))}
          </div>
        </Reveal>

        <section id="lineup" className="scroll-mt-24 pt-24">
          <Reveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="kicker mb-3">The lineup</p>
                <h2 className="display text-[34px] leading-[1.03] text-white sm:text-[44px]">
                  Five specialists.
                  <br />
                  <span className="serif-accent text-mint-soft">One switch.</span>
                </h2>
              </div>
              <p className="max-w-[330px] text-[13px] leading-relaxed text-muted">
                Every bot has one job and a personality of its own. Every entry pays ≥1.90× and
                models ≥78.7%. Start with Aurora.
              </p>
            </div>
          </Reveal>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BOTS.map((bot, index) => (
              <Reveal key={bot.slug} delay={index * 0.05}>
                <Link
                  href={authed ? `/app/bots/${bot.slug}` : "/signup"}
                  className="card card-hover group relative flex h-full flex-col overflow-hidden p-5"
                >
                  <span
                    className="absolute inset-x-5 top-0 h-px opacity-70"
                    style={{ background: `linear-gradient(90deg,transparent,${bot.accent},transparent)` }}
                  />
                  <div className="flex items-start justify-between">
                    <span className="index-num">0{index + 1}</span>
                    <div className="flex flex-col items-end gap-1.5">
                      <RiskBadge risk={bot.risk} />
                      {bot.recommended ? (
                        <span className="whitespace-nowrap rounded-full border border-mint/25 bg-mint/[0.08] px-2 py-0.5 font-mono text-[7.5px] font-medium uppercase tracking-[0.12em] text-mint">
                          Start here
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <BotGlyph bot={bot} size={44} mood={index % 2 === 0 ? "focused" : "happy"} active={index === 0} />
                    <div className="min-w-0">
                      <h3 className="display truncate text-[20px] font-semibold tracking-[-0.035em] text-white">
                        {bot.name}
                      </h3>
                      <p className="mt-0.5 truncate text-[11px] text-muted">{bot.tagline}</p>
                    </div>
                  </div>
                  <div className="mt-4 h-9 overflow-hidden">
                    <Sparkline
                      data={Array.from({ length: 14 }, (_, i) => i * 0.7 + Math.sin(i * 0.9 + index) * 1.6 + (i % 3) * 0.3)}
                      height={38}
                      strokeWidth={1.5}
                      color={bot.accent}
                      fill={false}
                      showDot
                    />
                  </div>
                  <div className="mt-auto flex items-end justify-between border-t border-white/[0.06] pt-4">
                    <div>
                      <p className="num text-[18px] font-medium" style={{ color: bot.accent }}>
                        +{bot.modeled30d}%
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">30-day model</p>
                    </div>
                    <span className="flex items-center gap-1 text-[11px] text-muted transition-colors group-hover:text-white">
                      Details <ChevronRight size={12} />
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
            <Reveal delay={0.25}>
              <div className="relative flex h-full min-h-[190px] flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.07] bg-[linear-gradient(150deg,rgba(215,243,106,0.09),rgba(184,168,255,0.07))] p-5">
                <div>
                  <p className="kicker">All five together</p>
                  <p className="mt-3 text-[16px] font-medium leading-snug text-white">
                    Diversify the night.
                    <br />
                    Run up to five at once.
                  </p>
                  <div className="mt-5 flex -space-x-2">
                    {BOTS.map((bot) => (
                      <BotGlyph key={bot.slug} bot={bot} size={26} className="ring-2 ring-[#0c0e16]" />
                    ))}
                  </div>
                </div>
                <Link
                  href={ctaHref}
                  className="mt-5 flex items-center gap-1.5 text-[12px] font-medium text-mint"
                >
                  Build your lineup <ArrowRight size={13} />
                </Link>
              </div>
            </Reveal>
          </div>
        </section>

        <section id="guard" className="scroll-mt-24 pt-24">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <Reveal>
              <div>
                <p className="kicker mb-3">Risk Guard</p>
                <h2 className="display text-[34px] leading-[1.03] text-white sm:text-[44px]">
                  It protects you
                  <br />
                  <span className="serif-accent text-mint-soft">while you&apos;re not looking.</span>
                </h2>
                <p className="mt-5 max-w-md text-[13.5px] leading-relaxed text-muted">
                  Every bot is wrapped in an automatic safety layer. When a strategy hits a rough
                  patch, Somnia notices before you do.
                </p>
                <div className="mt-7 space-y-4">
                  {[
                    ["Shrinks the position", "Up to 55% smaller sizing, plus daily loss shield and profit lock across all bots."],
                    ["Pauses the bot", "An 8-minute cool-off if losses keep stacking. No emotion involved."],
                    ["Tells you why", "A clear notification, never silent changes to your money."],
                  ].map(([title, copy]) => (
                    <div key={title} className="flex gap-3.5">
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-mint/25 bg-mint/10 text-mint">
                        <Check size={12} />
                      </span>
                      <div>
                        <p className="text-[13px] font-medium text-white">{title}</p>
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{copy}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="relative overflow-hidden rounded-[28px] border border-violet/20 bg-[linear-gradient(155deg,rgba(184,168,255,0.16),rgba(10,12,17,0.9))] p-6 sm:p-7">
                <div
                  className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full blur-[70px]"
                  style={{ background: "rgba(184,168,255,0.3)" }}
                />
                <div className="relative flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-9 place-items-center rounded-xl border border-violet/30 bg-violet/15 text-[#c4baff]">
                      <ShieldCheck size={16} />
                    </span>
                    <div>
                      <p className="text-[12.5px] font-medium text-white">Risk Guard</p>
                      <p className="text-[10px] text-white/45">Aurora · watching drawdown</p>
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/10 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-mint">
                    <span className="live-dot !size-1.5" /> Active
                  </span>
                </div>

                <div className="relative mt-7">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[10px] uppercase tracking-[0.14em] text-white/40">Position size</span>
                    <span className="num text-[13px] text-white/80">40%</span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/[0.07]">
                    <motion.div
                      initial={{ width: "100%" }}
                      whileInView={{ width: "40%" }}
                      viewport={{ once: true }}
                      transition={{ duration: 1.4, ease: [0.2, 0.8, 0.2, 1], delay: 0.3 }}
                      className="h-full rounded-full bg-gradient-to-r from-rose/80 via-gold to-mint"
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-[9px] text-white/30">
                    <span>drawdown detected</span>
                    <span>reduced automatically</span>
                  </div>
                </div>

                <div className="relative mt-6 rounded-2xl border border-white/[0.08] bg-black/25 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-violet/15 text-[#c4baff]">
                      <ShieldCheck size={13} />
                    </span>
                    <div>
                      <p className="text-[11px] font-medium text-white">Risk Guard active on Aurora</p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-white/50">
                        Position size reduced to 40% to protect your balance. We&apos;ll restore it as
                        soon as the bot recovers.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="relative mt-5 grid grid-cols-3 gap-2">
                  {[
                    ["100%", "before"],
                    ["40%", "in drawdown"],
                    ["12 min", "cool-off"],
                  ].map(([value, label]) => (
                    <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
                      <p className="num text-[13px] font-semibold text-white">{value}</p>
                      <p className="mt-0.5 text-[8.5px] uppercase tracking-[0.1em] text-white/35">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        <section id="pocket" className="scroll-mt-24 pt-24">
          <Reveal>
            <div className="text-center">
              <p className="kicker mb-3">Built for your pocket</p>
              <h2 className="display mx-auto max-w-xl text-[34px] leading-[1.03] text-white sm:text-[44px]">
                Feels like it shipped
                <br />
                <span className="serif-accent text-mint-soft">with your iPhone.</span>
              </h2>
            </div>
          </Reveal>
          <div className="mt-9 grid gap-3 md:grid-cols-3">
            {[
              {
                Icon: Smartphone,
                title: "Home screen native",
                copy: "Install in two taps. Full-screen, edge-to-edge, no browser chrome.",
              },
              {
                Icon: BellRing,
                title: "Wins, in your pocket",
                copy: "Push notifications when a bot wins or needs your attention — even when closed.",
              },
              {
                Icon: WifiOff,
                title: "Calm on bad signal",
                copy: "An offline shell that stays composed and syncs the moment you reconnect.",
              },
            ].map(({ Icon, title, copy }, index) => (
              <Reveal key={title} delay={index * 0.06}>
                <div className="card h-full p-5">
                  <span className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-mint">
                    <Icon size={18} />
                  </span>
                  <p className="mt-4 text-[14px] font-medium text-white">{title}</p>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{copy}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <Reveal>
          <section className="relative mt-24 overflow-hidden rounded-[32px] border border-white/[0.09] bg-[linear-gradient(150deg,rgba(215,243,106,0.13),rgba(11,14,19,0.9)_55%,rgba(184,168,255,0.1))] px-6 py-14 text-center sm:py-20">
            <div
              className="pointer-events-none absolute left-1/2 top-0 size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[100px]"
              style={{ background: "rgba(215,243,106,0.22)" }}
            />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-white/60">
                <Moon size={11} className="text-mint" /> Tonight
              </span>
              <h2 className="display mx-auto mt-6 max-w-lg text-[38px] leading-[0.98] text-white sm:text-[54px]">
                Let your money
                <br />
                <span className="serif-accent text-mint-soft">work the night.</span>
              </h2>
              <p className="mx-auto mt-5 max-w-sm text-[13px] leading-relaxed text-white/55">
                Set up in two minutes. Start with a demo and see how a night shift feels.
              </p>
              <Link href={ctaHref} className="btn btn-primary mt-8 h-[54px] px-7 text-[14.5px]">
                <Sparkles size={16} /> Start free
              </Link>
            </div>
          </section>
        </Reveal>

        <footer className="mt-16 border-t border-white/[0.06] py-10">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <LogoMark size={26} />
                <Wordmark className="text-[14px]" />
              </div>
              <p className="mt-3 max-w-xs text-[10.5px] leading-relaxed text-faint">
                Somnia is a simulated trading experience powered by Deriv market data. Performance
                figures are modeled, not live results. Trading involves risk. Not financial advice.
              </p>
            </div>
            <div className="flex gap-12">
              <div>
                <p className="kicker mb-2.5">Product</p>
                <div className="space-y-1.5 text-[11.5px] text-muted">
                  <a href="#lineup" className="block hover:text-white">The bots</a>
                  <a href="#guard" className="block hover:text-white">Risk Guard</a>
                  <a href="#pocket" className="block hover:text-white">On iPhone</a>
                </div>
              </div>
              <div>
                <p className="kicker mb-2.5">Account</p>
                <div className="space-y-1.5 text-[11.5px] text-muted">
                  <Link href="/login" className="block hover:text-white">Sign in</Link>
                  <Link href="/signup" className="block hover:text-white">Create account</Link>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-9 flex flex-col justify-between gap-2 border-t border-white/[0.05] pt-5 text-[9.5px] text-faint sm:flex-row">
            <span>© {new Date().getFullYear()} Somnia. All rights reserved.</span>
            <span className="flex items-center gap-1.5">
              <Zap size={10} /> Deriv market data · demo by default
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
}

function PhonePreview() {
  const aurora = getBot("aurora")!;
  const pulse = getBot("pulse")!;
  return (
    <div className="relative rounded-[38px] border border-white/12 bg-[#080a10] p-2.5 shadow-[0_50px_120px_-40px_rgba(0,0,0,0.95)]">
      <div className="relative overflow-hidden rounded-[30px] border border-white/[0.06] bg-[#080a10] px-4 pb-5 pt-3">
        <div className="mx-auto mb-3 flex items-center justify-between">
          <span className="h-1.5 w-14 rounded-full bg-white/10" />
          <span className="text-[8px] font-medium tracking-[0.2em] text-white/25">SOMNIA</span>
          <span className="size-1.5 rounded-full bg-mint/70" />
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[7.5px] font-semibold uppercase tracking-[0.18em] text-white/35">
              Simulated portfolio
            </span>
            <span className="flex items-center gap-1 text-[7.5px] text-mint">
              <span className="size-1 rounded-full bg-mint" /> live
            </span>
          </div>
          <p className="num mt-2 text-[27px] font-semibold leading-none tracking-[-0.04em] text-white">
            $1,055.38
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="rounded-full bg-mint/10 px-1.5 py-0.5 text-[7.5px] font-semibold text-mint">
              +$12.40 today
            </span>
            <span className="text-[7.5px] text-white/30">+5.5% all-time</span>
          </div>
          <div className="mt-1">
            <Sparkline
              data={[0, 2.4, 4.1, 3.6, 6.8, 8.2, 7.4, 10.6, 12.4, 15.8, 14.9, 18.4]}
              height={54}
              strokeWidth={1.6}
              color="#d7f36a"
            />
          </div>
        </div>

        <div className="mt-2.5 space-y-2">
          {[aurora, pulse].map((bot, index) => (
            <div
              key={bot.slug}
              className="flex items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-2.5"
            >
              <BotGlyph bot={bot} size={30} />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-medium text-white">{bot.name}</p>
                <p className="text-[8px] text-white/35">{bot.symbolLabel}</p>
              </div>
              <div className="text-right">
                <p className={`num text-[10px] font-semibold ${index === 0 ? "text-mint" : "text-mint"}`}>
                  {index === 0 ? "+$34.82" : "+$8.16"}
                </p>
                <p className="text-[7.5px] text-white/30">running</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-2 rounded-2xl border border-violet/20 bg-violet/[0.08] p-2.5">
          <span className="grid size-7 place-items-center rounded-lg bg-violet/15 text-[#c4baff]">
            <ShieldCheck size={12} />
          </span>
          <div>
            <p className="text-[9px] font-medium text-white">Risk Guard is on watch</p>
            <p className="text-[7.5px] text-white/40">Your bots can&apos;t overplay a bad night.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
