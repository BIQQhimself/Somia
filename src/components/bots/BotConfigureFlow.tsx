"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  Gauge,
  Info,
  Landmark,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { Button } from "@/components/ui/Button";
import { RiskBadge } from "@/components/ui/Pills";
import { useToast } from "@/components/ui/Toast";
import { getBot, RISK_PRESETS, type RiskTier } from "@/lib/bots";
import { MIN_WIN_PAYOUT } from "@/lib/engine-v2/policy";
import { cn, money } from "@/lib/utils";

const STEPS = [
  { kicker: "Step 1 of 6", title: "Where should it trade?", sub: "Choose the account." },
  { kicker: "Step 2 of 6", title: "How much per trade?", sub: "Base amount. Risk Guard can still reduce it." },
  { kicker: "Step 3 of 6", title: "How should it size?", sub: "Position style." },
  { kicker: "Step 4 of 6", title: "Set the win floor.", sub: "Only contracts paying at least this much are eligible." },
  { kicker: "Step 5 of 6", title: "Set the guardrails.", sub: "Daily stop, per-trade cap, total exposure." },
  { kicker: "Step 6 of 6", title: "Ready.", sub: "Review. Every setting can change later." },
];

const STYLES: Array<{ id: RiskTier; label: string; detail: string }> = [
  { id: "Conservative", label: "Conservative", detail: "0.7× the base amount. Smoothest curve." },
  { id: "Balanced", label: "Balanced", detail: "1.0× the base amount. Recommended." },
  { id: "Bold", label: "Bold", detail: "1.6× the base amount. Bigger swings." },
];

const AMOUNT_CHIPS = [1, 2, 5, 10, 25];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function BotConfigureFlow({
  slug,
  initialAccountId,
  initialRisk,
}: {
  slug: string;
  initialAccountId?: string;
  initialRisk?: RiskTier;
}) {
  const { data, refresh } = useAppData();
  const router = useRouter();
  const toast = useToast();
  const bot = getBot(slug);
  const run = data?.runs.find((item) => item.botSlug === slug && item.status === "running");
  const runId = run?.id;
  const runAccountId = run?.derivAccountId;
  const runRiskTier = run?.riskTier;
  const editing = Boolean(run);
  const [step, setStep] = useState(0);
  const [accountId, setAccountId] = useState(initialAccountId ?? "simulated");
  const [mode, setMode] = useState<"fixed" | "percent">("fixed");
  const [amount, setAmount] = useState(2);
  const [risk, setRisk] = useState<RiskTier>(initialRisk ?? "Balanced");
  const [dailyLoss, setDailyLoss] = useState(5);
  const [maxStake, setMaxStake] = useState(10);
  const [maxExposure, setMaxExposure] = useState(10);
  const [minPayout, setMinPayout] = useState(bot?.minPayout ?? MIN_WIN_PAYOUT);
  const [realConfirmed, setRealConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);

  const accounts = useMemo(() => {
    const linked = (data?.deriv.accounts ?? []).filter((account) => account.enabled);
    return [
      {
        id: "simulated",
        label: "Somnia practice",
        detail: "Simulated capital · no real money",
        type: "simulated" as const,
        balance: data?.dataSource === "simulated" ? data.stats.balance : 1000,
        currency: "USD",
      },
      ...linked.map((account) => ({
        id: account.accountId,
        label: `Deriv ${account.accountType}`,
        detail: `${account.accountId} · ${account.currency} ${account.balance.toFixed(2)}`,
        type: account.accountType,
        balance: account.balance,
        currency: account.currency,
      })),
    ];
  }, [data?.dataSource, data?.deriv.accounts, data?.stats.balance]);

  const selected = accounts.find((account) => account.id === accountId) ?? accounts[0];
  const isReal = selected?.type === "real";
  const balance = selected?.balance ?? data?.stats.balance ?? 1000;
  const currency = selected?.currency ?? "USD";

  useEffect(() => {
    if (!runId) return;
    let active = true;
    fetch(`/api/runs/${runId}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!active || !payload?.settings) return;
        const settings = payload.settings;
        setMode(settings.stakeMode === "percent" ? "percent" : "fixed");
        setAmount(settings.stakeMode === "percent" ? settings.stakeValue * 100 : settings.stakeValue);
        setDailyLoss(Math.round(settings.dailyLossLimitPct * 1000) / 10);
        setMaxStake(settings.maxStakePerTrade);
        setMaxExposure(Math.round(settings.maxExposurePct * 1000) / 10);
        setMinPayout(settings.minPayout ?? MIN_WIN_PAYOUT);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [runId]);

  useEffect(() => {
    if (!runId) return;
    setAccountId(runAccountId ?? "simulated");
    setRisk((runRiskTier as RiskTier) ?? "Balanced");
  }, [runId, runAccountId, runRiskTier]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  if (!bot || !data) return null;

  const multiplier = RISK_PRESETS[risk].stakeMultiplier;
  const baseAmount = mode === "percent" ? (balance * amount) / 100 : amount;
  const estimatedStake = Math.min(baseAmount * multiplier, maxStake, balance * 0.03);
  const dailyLossAmount = (balance * dailyLoss) / 100;
  const exposureAmount = (balance * maxExposure) / 100;
  const validAmount = amount >= (mode === "percent" ? 0.1 : 0.35);
  const validMaxStake = maxStake >= 0.35 && maxStake <= 50;
  const validGuardrails = dailyLoss >= 1 && dailyLoss <= 17 && maxExposure >= 1 && maxExposure <= 12;
  const validPayout = Number.isFinite(minPayout) && minPayout >= MIN_WIN_PAYOUT;
  const canContinue =
    step === 0
      ? Boolean(selected) && (!isReal || realConfirmed)
      : step === 1
        ? validAmount && validMaxStake
        : step === 2
          ? Boolean(risk)
          : step === 3
            ? validPayout
            : step === 4
              ? validGuardrails
              : true;

  const settings = {
    stakeMode: mode,
    stakeValue: mode === "percent" ? Math.round((amount / 100) * 10000) / 10000 : Math.round(amount * 100) / 100,
    dailyLossLimitPct: Math.round((dailyLoss / 100) * 10000) / 10000,
    maxStakePerTrade: Math.round(maxStake * 100) / 100,
    maxExposurePct: Math.round((maxExposure / 100) * 10000) / 10000,
    maxConcurrentTrades: 5,
    minPayout: Math.round(minPayout * 100) / 100,
  };

  const save = async () => {
    setLoading(true);
    try {
      if (run) {
        const response = await fetch(`/api/runs/${run.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settings),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.message ?? payload.error ?? "Could not save settings.");
        }
        await refresh();
        toast.success("Guardrails updated", `${bot.name} will use the new limits on its next entry.`);
        router.push(`/app/bots/${bot.slug}`);
        return;
      }

      const response = await fetch(`/api/bots/${bot.slug}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          riskTier: risk,
          accountId: selected?.type === "simulated" ? "simulated" : selected?.id,
          confirmReal: isReal ? realConfirmed : false,
          settings,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload.error === "onboarding_required") {
          router.push(`/onboarding?bot=${bot.slug}&risk=${risk}&account=${encodeURIComponent(selected?.id ?? "simulated")}`);
          return;
        }
        if (payload.error === "deriv_required") {
          toast.error("Connect Deriv first", "Link a demo account, or use Somnia practice.");
          router.push("/app/profile?connect=1");
          return;
        }
        throw new Error(payload.message ?? payload.error ?? "Could not start this bot.");
      }
      await refresh();
      toast.success(`${bot.name} is on watch`, `Trading ${money(estimatedStake, currency)} per entry.`);
      router.push("/app");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const next = () => {
    if (step < STEPS.length - 1) setStep((value) => value + 1);
    else void save();
  };

  return (
    <div className="mx-auto max-w-[640px] pb-32 sm:pb-8">
      <Link
        href={`/app/bots/${bot.slug}`}
        className="inline-flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-white"
      >
        <ChevronLeft size={14} /> {bot.name}
      </Link>

      <div className="mt-6 flex items-center gap-3">
        <BotGlyph bot={bot} size={48} mood={editing ? "focused" : "happy"} active={!editing} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-white">
            {editing ? `Adjust ${bot.name}` : `Wake ${bot.name}`} <RiskBadge risk={bot.risk} />
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {editing ? "Changes apply to the next entry." : `${bot.symbolLabel} · ${bot.strategy}`}
          </p>
        </div>
        <span className="rounded-full border border-mint/20 bg-mint/[0.07] px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-mint">
          {editing ? "Live bot" : "New bot"}
        </span>
      </div>

      <div className="mt-7 flex gap-1.5">
        {STEPS.map((_, index) => (
          <div key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <motion.div
              className="h-full rounded-full bg-mint"
              initial={false}
              animate={{ width: step > index ? "100%" : step === index ? "46%" : "0%" }}
              transition={{ type: "spring", stiffness: 340, damping: 32 }}
            />
          </div>
        ))}
      </div>

      <div className="mt-8 min-h-[430px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 16, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: -12, filter: "blur(3px)" }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <p className="kicker">{STEPS[step].kicker}</p>
            <h1 className="display mt-3 text-[31px] leading-[1.06] text-white sm:text-[38px]">{STEPS[step].title}</h1>
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">{STEPS[step].sub}</p>

            <div className="mt-7">
              {step === 0 ? (
                <div className="space-y-2.5">
                  {accounts.map((account) => {
                    const active = selected?.id === account.id;
                    return (
                      <button
                        key={account.id}
                        type="button"
                        disabled={editing}
                        onClick={() => {
                          setAccountId(account.id);
                          setRealConfirmed(false);
                        }}
                        className={cn(
                          "flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all active:scale-[0.99]",
                          active ? "border-mint/35 bg-mint/[0.07]" : "border-white/[0.07] bg-white/[0.025] hover:border-white/15",
                          editing && !active && "opacity-45"
                        )}
                      >
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", active ? "border-mint/30 bg-mint/10 text-mint" : "border-white/10 bg-white/[0.03] text-muted")}>
                          {account.type === "simulated" ? <Wallet size={17} /> : <Landmark size={17} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-medium text-white">{account.label}</span>
                          <span className="mt-0.5 block truncate text-[10.5px] text-muted">{account.detail}</span>
                        </span>
                        {account.type === "real" ? (
                          <span className="rounded-full border border-gold/25 bg-gold/[0.08] px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-gold">Real</span>
                        ) : account.type === "demo" ? (
                          <span className="rounded-full border border-mint/20 bg-mint/[0.08] px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-mint">Demo</span>
                        ) : null}
                        {active ? <Check size={15} className="text-mint" /> : null}
                      </button>
                    );
                  })}
                  {isReal ? (
                    <label className="flex items-start gap-2.5 rounded-2xl border border-gold/20 bg-gold/[0.04] p-3.5 text-[10.5px] leading-relaxed text-muted">
                      <input
                        type="checkbox"
                        checked={realConfirmed}
                        onChange={(event) => setRealConfirmed(event.target.checked)}
                        className="mt-0.5 size-4 accent-[#ffc46b]"
                      />
                      <span>I understand this places real-money contracts on {selected?.id}. The 78.7% floor filters entries, but broker outcomes are not guaranteed. The loss shield pauses live entries after 2 losses in a row and stops the bot after 3.</span>
                    </label>
                  ) : (
                    <p className="flex items-start gap-1.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 text-[10.5px] leading-relaxed text-faint">
                      <Info size={12} className="mt-0.5 shrink-0" />
                      {selected?.type === "demo"
                        ? "Deriv demo. The 78.7% floor filters every entry. Broker results vary. The loss shield pauses live entries after 2 losses in a row and stops the bot after 3."
                        : "Simulated capital. No real money."}
                    </p>
                  )}
                </div>
              ) : null}

              {step === 1 ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-2">
                    {(["fixed", "percent"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setMode(option);
                          setAmount(option === "percent" ? 0.5 : 2);
                        }}
                        className={cn(
                          "rounded-2xl border px-4 py-3 text-left transition-all",
                          mode === option ? "border-mint/35 bg-mint/[0.07]" : "border-white/[0.07] bg-white/[0.025]"
                        )}
                      >
                        <p className="text-[12.5px] font-medium text-white">{option === "fixed" ? "Fixed amount" : "Percent of balance"}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{option === "fixed" ? "Same stake every trade" : "Shrinks as balance falls"}</p>
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[11.5px] font-medium text-white">{mode === "fixed" ? "Base stake" : "Percent per trade"}</p>
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">{currency}</span>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-[18px] text-faint">{mode === "fixed" ? "$" : "%"}</span>
                      <input
                        type="number"
                        min={mode === "fixed" ? 0.35 : 0.1}
                        max={mode === "fixed" ? 50 : 3}
                        step={mode === "fixed" ? 0.5 : 0.1}
                        value={amount}
                        onChange={(event) => setAmount(Number(event.target.value))}
                        className="num w-full bg-transparent text-[34px] font-semibold leading-none text-white outline-none"
                      />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {(mode === "fixed" ? AMOUNT_CHIPS : [0.25, 0.5, 1, 2, 3]).map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setAmount(value)}
                          className={cn(
                            "rounded-full border px-3 py-1.5 font-mono text-[9px] transition-all active:scale-[0.97]",
                            amount === value ? "border-mint/35 bg-mint/10 text-mint" : "border-white/[0.08] bg-white/[0.03] text-muted hover:text-white"
                          )}
                        >
                          {mode === "fixed" ? `$${value}` : `${value}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                      <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Estimated per trade</p>
                      <p className="num mt-1 text-[13px] font-semibold text-mint">{money(estimatedStake, currency)}</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                      <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">Your per-trade cap</p>
                      <p className="num mt-1 text-[13px] font-semibold text-white">{money(maxStake, currency)}</p>
                    </div>
                  </div>
                  {!validAmount || !validMaxStake ? (
                    <p className="rounded-xl border border-rose/20 bg-rose/[0.07] px-3 py-2.5 text-[11px] text-rose">
                      Minimum $0.35. Cap $0.35–$50.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {step === 2 ? (
                <div className="space-y-2.5">
                  {STYLES.map((style) => {
                    const active = risk === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setRisk(style.id)}
                        className={cn(
                          "flex w-full items-center gap-3.5 rounded-2xl border px-4 py-4 text-left transition-all active:scale-[0.99]",
                          active ? "border-mint/35 bg-mint/[0.07] shadow-[0_0_0_1px_rgba(215,243,106,0.1)]" : "border-white/[0.07] bg-white/[0.025] hover:border-white/15"
                        )}
                      >
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", active ? "border-mint/30 bg-mint/10 text-mint" : "border-white/10 bg-white/[0.03] text-muted")}>
                          <Gauge size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-medium text-white">{style.label}</span>
                          <span className="mt-0.5 block text-[10.5px] text-muted">{style.detail}</span>
                        </span>
                        <span className="font-mono text-[10px] text-faint">{RISK_PRESETS[style.id].stakeMultiplier.toFixed(1)}×</span>
                      </button>
                    );
                  })}
                  <p className="flex items-center gap-1.5 text-[10.5px] text-faint">
                    <ShieldCheck size={12} /> Risk Guard only reduces size.
                  </p>
                </div>
              ) : null}

              {step === 3 ? (
                <div className="space-y-4">
                  <div className="relative overflow-hidden rounded-3xl border border-mint/20 bg-mint/[0.045] p-5">
                    <div className="pointer-events-none absolute -right-10 -top-16 size-40 rounded-full bg-mint/[0.12] blur-[50px]" />
                    <div className="relative">
                      <p className="kicker text-mint/70">Minimum payout</p>
                      <div className="mt-2 flex items-end gap-2">
                        <motion.span
                          key={minPayout}
                          initial={{ opacity: 0.5, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16 }}
                          className="num text-[52px] font-semibold leading-[0.9] tracking-[-0.05em] text-white"
                        >
                          {minPayout.toFixed(2)}×
                        </motion.span>
                        <span className="mb-1.5 text-[11px] text-muted">per win</span>
                      </div>
                      <p className="mt-2 text-[11px] text-muted">
                        A $10 stake wins at least {money(10 * (minPayout - 1), currency)}.
                      </p>
                      <p className="mt-2 flex items-center gap-1.5 text-[10px] text-mint/80">
                        <ShieldCheck size={11} /> {bot.winRateFloor}% win-rate floor always applies.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={MIN_WIN_PAYOUT}
                        step={0.01}
                        value={minPayout}
                        onChange={(event) => setMinPayout(Number(event.target.value))}
                        className="w-full bg-transparent text-[18px] font-semibold tracking-[-0.03em] text-white outline-none"
                        aria-label="Minimum payout floor"
                      />
                      <span className="text-[13px] text-muted">×</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[MIN_WIN_PAYOUT, 1.92, 1.94, 2].map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setMinPayout(value)}
                          className={cn(
                            "rounded-full border px-3 py-1.5 font-mono text-[9px] transition-all active:scale-[0.97]",
                            Math.abs(minPayout - value) < 0.001
                              ? "border-mint/35 bg-mint/10 text-mint"
                              : "border-white/[0.08] bg-white/[0.03] text-muted hover:text-white"
                          )}
                        >
                          {value.toFixed(2)}×
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-faint">
                    No maximum. Higher floors are stricter. {bot.name} waits rather than taking a cheaper contract.
                  </p>
                </div>
              ) : null}

              {step === 4 ? (
                <div className="space-y-4">
                  <GuardInput
                    label="Daily loss limit"
                    detail="Trading pauses for the day if this is hit."
                    value={dailyLoss}
                    min={1}
                    max={17}
                    step={0.5}
                    suffix="%"
                    amount={money(dailyLossAmount, currency)}
                    onChange={setDailyLoss}
                  />
                  <GuardInput
                    label="Max per trade"
                    detail="Hard ceiling for any single entry."
                    value={maxStake}
                    min={0.35}
                    max={50}
                    step={0.5}
                    prefix="$"
                    amount={money(maxStake, currency)}
                    onChange={setMaxStake}
                  />
                  <GuardInput
                    label="Max total exposure"
                    detail="All open positions together cannot exceed this."
                    value={maxExposure}
                    min={1}
                    max={12}
                    step={0.5}
                    suffix="%"
                    amount={money(exposureAmount, currency)}
                    onChange={setMaxExposure}
                  />
                  <div className="rounded-2xl border border-mint/15 bg-mint/[0.045] p-3.5">
                    <p className="flex items-center gap-2 text-[11.5px] font-medium text-mint-soft">
                      <ShieldCheck size={14} /> Server caps still apply
                    </p>
                    <p className="mt-1 pl-[22px] text-[11px] text-muted">
                      Hard caps: $50 per trade · 3% of balance.
                    </p>
                  </div>
                  {!validGuardrails ? (
                    <p className="rounded-xl border border-rose/20 bg-rose/[0.07] px-3 py-2.5 text-[11px] text-rose">
                      Daily loss 1–17% · exposure 1–12%.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {step === 5 ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                    <p className="kicker">Your decisions</p>
                    <div className="mt-3 space-y-2.5 text-[11.5px]">
                      {[
                        ["Account", selected?.label ?? "Somnia practice"],
                        ["Base amount", mode === "fixed" ? money(amount, currency) : `${amount}% of balance`],
                        ["Position style", `${risk} · ${multiplier.toFixed(1)}×`],
                        ["Min payout", `${minPayout.toFixed(2)}×`],
                        ["Win-rate floor", `${bot.winRateFloor}%`],
                        ["Estimated per trade", money(estimatedStake, currency)],
                        ["Daily loss limit", `${dailyLoss}% · ${money(dailyLossAmount, currency)}`],
                        ["Max per trade", money(maxStake, currency)],
                        ["Max exposure", `${maxExposure}% · ${money(exposureAmount, currency)}`],
                      ].map(([label, value]) => (
                        <div key={label} className="flex items-center justify-between gap-3">
                          <span className="text-faint">{label}</span>
                          <span className="text-right font-medium text-white">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-mint/15 bg-mint/[0.045] p-4">
                    <p className="flex items-center gap-2 text-[12px] font-medium text-mint-soft">
                      <Sparkles size={14} /> {editing ? "Applies on the next entry" : `${bot.name} is ready`}
                    </p>
                  </div>
                  <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-faint">
                    <Info size={12} className="mt-0.5 shrink-0" />
                    {isReal
                      ? "Real trading is gated. Somnia does not charge a fee."
                      : "No deposit. Practice results are simulated."}
                  </p>
                </div>
              ) : null}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-8 space-y-3">
        <div className="flex gap-2.5">
          <button
            onClick={() => (step > 0 ? setStep((value) => value - 1) : router.push(`/app/bots/${bot.slug}`))}
            className="btn btn-ghost size-12 shrink-0 rounded-full p-0"
            aria-label="Back"
          >
            <ArrowLeft size={17} />
          </button>
          <Button
            size="lg"
            className="flex-1"
            loading={loading}
            disabled={!canContinue}
            onClick={next}
            icon={step === STEPS.length - 1 ? <Sparkles size={17} /> : <ArrowRight size={16} />}
          >
            {step === STEPS.length - 1
              ? editing
                ? "Save changes"
                : `Start ${bot.name} · ${money(estimatedStake, currency)}/trade`
              : "Continue"}
          </Button>
        </div>
        <p className="hidden items-center justify-center gap-1.5 text-center text-[10px] text-faint sm:flex">
          <SlidersHorizontal size={11} />
          {editing ? "Change these again at any time." : "Saved per bot."}
        </p>
      </div>
    </div>
  );
}

function GuardInput({
  label,
  detail,
  value,
  min,
  max,
  step,
  prefix,
  suffix,
  amount,
  onChange,
}: {
  label: string;
  detail: string;
  value: number;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
  amount: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium text-white">{label}</p>
          <p className="mt-0.5 text-[10px] text-muted">{detail}</p>
        </div>
        <p className="num shrink-0 text-[14px] font-semibold text-mint">{amount}</p>
      </div>
      <div className="mt-3.5 flex items-center gap-3">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-1.5 flex-1 accent-[#d7f36a]"
        />
        <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-black/20 px-2 py-1.5">
          {prefix ? <span className="text-[10px] text-faint">{prefix}</span> : null}
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(event) => onChange(clamp(Number(event.target.value), min, max))}
            className="num w-12 bg-transparent text-right text-[12px] text-white outline-none"
          />
          {suffix ? <span className="text-[10px] text-faint">{suffix}</span> : null}
        </div>
      </div>
    </div>
  );
}
