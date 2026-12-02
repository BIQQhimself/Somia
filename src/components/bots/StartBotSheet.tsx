"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Info, ShieldCheck, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { RiskBadge } from "@/components/ui/Pills";
import { useAppData } from "@/components/app/AppDataProvider";
import { useToast } from "@/components/ui/Toast";
import { RISK_PRESETS, type BotDefinition, type RiskTier } from "@/lib/bots";
import { cn, money } from "@/lib/utils";

const OPTIONS: RiskTier[] = ["Conservative", "Balanced", "Bold"];

export function StartBotSheet({
  bot,
  open,
  onClose,
}: {
  bot: BotDefinition | null;
  open: boolean;
  onClose: () => void;
}) {
  const { data, startBot, busy } = useAppData();
  const router = useRouter();
  const toast = useToast();
  const [risk, setRisk] = useState<RiskTier>("Balanced");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [realConfirmed, setRealConfirmed] = useState(false);
  const loading = bot ? busy === `start:${bot.slug}` : false;

  const linked = useMemo(() => data?.deriv.accounts ?? [], [data?.deriv.accounts]);
  const enabledLinked = useMemo(() => linked.filter((account) => account.enabled), [linked]);
  const options = useMemo(
    () => [
      ...(data?.account
        ? [{ id: "simulated", label: "Somnia practice", detail: "Simulated funds", type: "simulated" as const }]
        : []),
      ...enabledLinked.map((account) => ({
        id: account.accountId,
        label: `Deriv ${account.accountType === "real" ? "real" : "demo"}`,
        detail: `${account.accountId} · ${account.currency} ${account.balance.toFixed(2)}`,
        type: account.accountType,
      })),
    ],
    [data?.account, enabledLinked]
  );
  const selected = options.find((option) => option.id === accountId) ?? options[0] ?? null;
  const selectedAccount = selected && selected.type !== "simulated" ? linked.find((item) => item.accountId === selected.id) ?? null : null;
  const currency = selectedAccount?.currency ?? data?.account?.currency ?? "USD";
  const isReal = selected?.type === "real";

  useEffect(() => {
    if (!data) return;
    if (accountId && options.some((option) => option.id === accountId)) return;
    const preferred =
      data.deriv.activeAccountId && enabledLinked.some((account) => account.accountId === data.deriv.activeAccountId)
        ? data.deriv.activeAccountId
        : options[0]?.id ?? null;
    setAccountId(preferred);
  }, [data, accountId, enabledLinked, options]);

  const stake = useMemo(() => {
    if (!bot) return 0;
    const settings = data?.profile.riskSettings;
    if (!settings) return bot.stakeBase;
    const raw =
      settings.stakeMode === "percent"
        ? (data?.stats.balance ?? 1000) * settings.stakeValue
        : settings.stakeValue;
    const sized = raw * RISK_PRESETS[risk].stakeMultiplier;
    return Math.round(Math.min(sized, settings.maxStakePerTrade, (data?.stats.balance ?? 1000) * 0.05) * 100) / 100;
  }, [bot, data?.profile.riskSettings, data?.stats.balance, risk]);

  if (!bot) return null;

  const handleStart = async () => {
    if (isReal && !realConfirmed) {
      toast.error("Confirm real trading", "Tick the confirmation before starting on a real account.");
      return;
    }
    if (!data?.profile.onboarded) {
      onClose();
      const accountQuery = selected
        ? `&account=${encodeURIComponent(selected.type === "simulated" ? "simulated" : selected.id)}`
        : "";
      const realQuery = isReal ? "&real=1" : "";
      router.push(`/onboarding?bot=${bot.slug}&risk=${risk}${accountQuery}${realQuery}`);
      return;
    }
    if (!options.length) {
      onClose();
      toast.error("Connect Deriv first", "Link a demo account to switch your bot on.");
      router.push("/app/profile?connect=1");
      return;
    }
    if (isReal && !realConfirmed) {
      toast.error("Confirm real trading", "Tick the confirmation before starting on a real account.");
      return;
    }
    try {
      await startBot(
        bot.slug,
        risk,
        selected?.type === "simulated" ? "simulated" : selected?.id,
        isReal
      );
      onClose();
      router.push("/app");
    } catch (error) {
      const typed = error as Error & { code?: string };
      if (typed.code === "onboarding_required") {
        onClose();
        router.push(`/onboarding?bot=${bot.slug}&risk=${risk}`);
        return;
      }
      if (typed.code === "deriv_required") {
        onClose();
        router.push("/app/profile?connect=1");
        return;
      }
      toast.error(typed.message || "Could not start this bot");
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Run ${bot.name}`}
      description={bot.tagline}
      footer={
        <div className="space-y-3">
          <Button
            size="lg"
            className="w-full"
            loading={loading}
            disabled={isReal && !realConfirmed}
            onClick={handleStart}
            icon={<Sparkles size={17} />}
          >
            {isReal && !realConfirmed ? `Confirm ${bot.name}` : `Start ${bot.name}`} · {money(stake, currency)}/trade
          </Button>
          <p className="flex items-start gap-1.5 text-center text-[10.5px] leading-relaxed text-faint">
            <Info size={12} className="mt-0.5 shrink-0" />
            {isReal
              ? "Real money is blocked until a demo combo passes the 500-trade gate, beats its random control, and passes out-of-sample validation."
              : selected?.type === "demo"
                ? "Demo contracts on Deriv. The shared engine selects the market and contract; no real money is used."
                : "Simulated practice on Deriv market data, not live trading. Results are simulated."}
          </p>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
          <BotGlyph bot={bot} size={46} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-white">{bot.name}</p>
              <RiskBadge risk={bot.risk} />
            </div>
            <p className="mt-1 text-[11.5px] text-muted">
              {bot.symbolLabel} · {bot.strategy}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold text-mint">Shared engine</p>
            <p className="text-[10px] text-faint">demo validation required</p>
          </div>
        </div>

        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[12.5px] font-medium text-white">Where should it trade?</p>
            <span className="text-[10.5px] text-faint">execution</span>
          </div>
          <div className="space-y-2">
            {options.length ? (
              options.map((option) => {
                const active = selected?.id === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setAccountId(option.id);
                      setRealConfirmed(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all",
                      active
                        ? "border-mint/35 bg-mint/[0.07]"
                        : "border-white/[0.07] bg-white/[0.025] hover:border-white/15"
                    )}
                  >
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", active ? "border-mint bg-mint" : "border-white/20")}>
                      {active ? <span className="size-1.5 rounded-full bg-[#03221a]" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-white">{option.label}</span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-muted">{option.detail}</span>
                    </span>
                    {option.type === "real" ? (
                      <span className="rounded-full border border-gold/20 bg-gold/[0.08] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.08em] text-gold">Real</span>
                    ) : option.type === "demo" ? (
                      <span className="rounded-full border border-mint/20 bg-mint/[0.08] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.08em] text-mint">Demo</span>
                    ) : null}
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push("/app/profile?connect=1");
                }}
                className="w-full rounded-2xl border border-[#ff444f]/25 bg-[#ff444f]/[0.06] p-4 text-left"
              >
                <p className="text-[12.5px] font-medium text-white">Connect Deriv to trade</p>
                <p className="mt-0.5 text-[10.5px] text-muted">Paste an API token in a few seconds. Demo is enabled by default.</p>
              </button>
            )}
          </div>
        </div>

        {isReal ? (
          <label className="flex items-start gap-2.5 rounded-2xl border border-gold/20 bg-gold/[0.04] p-3.5 text-[10.5px] leading-relaxed text-muted">
            <input
              type="checkbox"
              checked={realConfirmed}
              onChange={(event) => setRealConfirmed(event.target.checked)}
              className="mt-0.5 size-4 accent-[#f2c46d]"
            />
            <span>
              I understand this bot will place real-money contracts on Deriv account {selected?.id}. Risk Guard limits stake, but losses are real.
            </span>
          </label>
        ) : null}

        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[12.5px] font-medium text-white">How should it size positions?</p>
            <span className="text-[10.5px] text-faint">per trade</span>
          </div>
          <div className="space-y-2">
            {OPTIONS.map((option) => {
              const preset = RISK_PRESETS[option];
              const selected = risk === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRisk(option)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all",
                    selected
                      ? "border-mint/35 bg-mint/[0.07] shadow-[0_0_0_1px_rgba(62,232,169,0.12)]"
                      : "border-white/[0.07] bg-white/[0.025] hover:border-white/15"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border",
                      selected ? "border-mint bg-mint" : "border-white/20"
                    )}
                  >
                    {selected ? <span className="size-1.5 rounded-full bg-[#03221a]" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-white">{preset.label}</span>
                    <span className="mt-0.5 block text-[10.5px] text-muted">{preset.description}</span>
                  </span>
                  <span className="text-[10px] text-faint">server-capped</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-mint/15 bg-mint/[0.045] p-3.5">
          <p className="flex items-center gap-2 text-[11.5px] font-medium text-mint-soft">
            <ShieldCheck size={14} /> Risk Guard included
          </p>
          <p className="mt-1 pl-[22px] text-[11px] leading-relaxed text-muted">
            If {bot.name} enters drawdown, we automatically shrink its position size — up to 55% —
            and a daily loss shield plus a profit lock protect all bots together.
          </p>
        </div>

        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] text-faint">
            {data?.stats.activeCount ?? 0} of 5 bots running
          </span>
          <span className="flex items-center gap-1 text-[11px] text-muted">
            Auto-stops at your limit <ArrowRight size={11} />
          </span>
        </div>
      </div>
    </Sheet>
  );
}
