"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Loader2, ShieldCheck, Sparkles, X } from "lucide-react";
import { LogoMark } from "@/components/ui/Logo";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { useToast } from "@/components/ui/Toast";
import { getBot, type RiskTier } from "@/lib/bots";
import { cn, money } from "@/lib/utils";

type Experience = "New" | "Some" | "Experienced";
type Goal = "Grow savings" | "Extra income" | "Learn trading";

const QUESTIONS = [
  {
    key: "experience",
    kicker: "Question 1 · you",
    title: "How much trading have you done?",
    sub: "No wrong answers. This only changes how much we explain.",
    options: [
      { value: "New", label: "None at all", detail: "Perfect. We keep everything automatic." },
      { value: "Some", label: "A little", detail: "You've seen a chart before." },
      { value: "Experienced", label: "I trade regularly", detail: "Give me the numbers." },
    ],
  },
  {
    key: "goal",
    kicker: "Question 2 · your goal",
    title: "Why are you here?",
    sub: "Somnia is a simulated night shift — your goal shapes the vibe.",
    options: [
      { value: "Grow savings", label: "Grow my savings", detail: "Slow, steady, low drama." },
      { value: "Extra income", label: "Build extra income", detail: "More action, more upside." },
      { value: "Learn trading", label: "Learn how this works", detail: "Watch first, learn by seeing." },
    ],
  },
  {
    key: "risk",
    kicker: "Question 3 · comfort",
    title: "How should a bad night feel?",
    sub: "We tune position size and Risk Guard around your answer.",
    options: [
      { value: "Conservative", label: "Barely noticeable", detail: "Small positions. Smoothest curve." },
      { value: "Balanced", label: "A little bumpy", detail: "The recommended middle ground." },
      { value: "Bold", label: "I can handle it", detail: "Bigger swings, bigger potential." },
    ],
  },
];

const CAPITALS = [250, 500, 1000, 5000];

export function OnboardingFlow({
  botSlug,
  risk,
  accountId,
  real,
}: {
  botSlug: string;
  risk: RiskTier;
  accountId?: string;
  real?: boolean;
}) {
  const bot = getBot(botSlug) ?? getBot("aurora")!;
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [comfort, setComfort] = useState<RiskTier | null>(null);
  const [capital, setCapital] = useState<number>(1000);
  const [phase, setPhase] = useState<"questions" | "starting" | "done">("questions");
  const [error, setError] = useState<string | null>(null);

  const answers = useMemo(
    () => ({ experience, goal, risk: comfort, capital }),
    [experience, goal, comfort, capital]
  );

  const canContinue =
    step === 0 ? Boolean(experience) : step === 1 ? Boolean(goal) : step === 2 ? Boolean(comfort) : Boolean(capital);

  const next = () => {
    if (step < QUESTIONS.length) setStep((value) => value + 1);
  };
  const back = () => {
    if (step > 0) setStep((value) => value - 1);
    else router.push("/app/bots");
  };

  const finish = async () => {
    setPhase("starting");
    setError(null);
    try {
      const profileResponse = await fetch("/api/me/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          experience: answers.experience,
          goal: answers.goal,
          risk: answers.risk,
          capital: answers.capital,
        }),
      });
      if (!profileResponse.ok) {
        const payload = await profileResponse.json().catch(() => ({}));
        setError(payload.error ?? "Could not save your answers.");
        setPhase("questions");
        return;
      }

      const dashboard = await fetch("/api/dashboard", { cache: "no-store" })
        .then((response) => response.json())
        .catch(() => null);
      if (!dashboard?.account && !dashboard?.deriv?.accounts?.length) {
        await fetch("/api/account/practice", { method: "POST" }).catch(() => null);
      }

      const start = () =>
        fetch(`/api/bots/${bot.slug}/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            riskTier: comfort ?? risk,
            accountId: accountId || undefined,
            confirmReal: Boolean(real),
          }),
        });

      const startResponse = await start();
      const payload = await startResponse.json().catch(() => ({}));
      if (!startResponse.ok) {
        if (payload.error === "deriv_required") {
          toast.error("One last step", "Connect Deriv to switch your new bot on.");
          router.push("/app/profile?connect=1");
          return;
        }
        setError(payload.message ?? payload.error ?? "Could not start this bot.");
        setPhase("questions");
        return;
      }

      setPhase("done");
      setTimeout(() => {
        router.push("/app");
        router.refresh();
      }, 1900);
    } catch {
      setError("Network error. Try again.");
      setPhase("questions");
    }
  };

  if (phase !== "questions") {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 22 }}
          className="relative"
        >
          <span className="absolute -inset-10 rounded-full blur-2xl" style={{ background: `${bot.accent}22` }} />
          <span className="relative block">
            <BotGlyph bot={bot} size={92} className="rounded-[28px]" />
          </span>
          <motion.span
            className="absolute -inset-4 rounded-[40px] border"
            style={{ borderColor: `${bot.accent}35` }}
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
          />
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="kicker mt-10"
        >
          {phase === "starting" ? "Waking up" : "You're all set"}
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.38 }}
          className="display mt-3 text-[32px] text-white"
        >
          {phase === "starting" ? `${bot.name} is on watch` : "Your night shift begins"}
        </motion.h1>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55 }}
          className="mt-6 space-y-2.5 text-left"
        >
          {[
            `${bot.symbolLabel} market linked`,
            `Risk Guard armed · ${comfort ?? risk} sizing`,
            accountId && accountId !== "simulated"
              ? "Deriv account linked"
              : `Simulated capital ${money(capital, "USD")}`,
          ].map((item, index) => (
            <motion.p
              key={item}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 + index * 0.18 }}
              className="flex items-center gap-2 text-[12.5px] text-muted"
            >
              <span className="grid size-5 place-items-center rounded-full bg-mint/15 text-mint">
                <Check size={11} />
              </span>
              {item}
            </motion.p>
          ))}
        </motion.div>
        {phase === "starting" ? (
          <Loader2 size={18} className="mt-8 animate-spin text-mint" />
        ) : (
          <p className="mt-8 text-[11.5px] text-faint">Taking you to your dashboard…</p>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-5 pb-[calc(var(--safe-bottom)+24px)] pt-[calc(var(--safe-top)+16px)]">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2.5">
          <LogoMark size={28} />
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-faint">Setup</span>
        </span>
        <Link
          href="/app/bots"
          className="grid size-9 place-items-center rounded-full bg-white/[0.05] text-muted transition-colors hover:text-white"
          aria-label="Close"
        >
          <X size={15} />
        </Link>
      </div>

      <div className="mt-7 flex gap-1.5">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <motion.div
              className="h-full rounded-full bg-mint"
              initial={false}
              animate={{ width: step > index ? "100%" : step === index ? "40%" : "0%" }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          </div>
        ))}
      </div>

      <div className="mt-7 flex items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-2.5">
        <BotGlyph bot={bot} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[11.5px] font-medium text-white">Setting up {bot.name}</p>
          <p className="text-[9.5px] text-faint">Your first bot · {bot.symbolLabel}</p>
        </div>
        <span className="rounded-full border border-mint/20 bg-mint/[0.08] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.1em] text-mint">
          First bot
        </span>
      </div>

      <div className="mt-9 flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -22 }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {step < QUESTIONS.length ? (
              <QuestionStep
                question={QUESTIONS[step]}
                value={step === 0 ? experience : step === 1 ? goal : comfort}
                onSelect={(value) => {
                  if (step === 0) setExperience(value as Experience);
                  if (step === 1) setGoal(value as Goal);
                  if (step === 2) setComfort(value as RiskTier);
                }}
              />
            ) : (
              <CapitalStep capital={capital} onSelect={setCapital} />
            )}
          </motion.div>
        </AnimatePresence>

        {error ? (
          <p className="mt-4 rounded-xl border border-rose/20 bg-rose/[0.07] px-3 py-2.5 text-[11.5px] text-rose">
            {error}
          </p>
        ) : null}
      </div>

      <div className="mt-8 space-y-3">
        <div className="flex gap-2.5">
          <button onClick={back} aria-label="Back" className="btn btn-ghost size-12 shrink-0 rounded-full p-0">
            <ArrowLeft size={17} />
          </button>
          {step < QUESTIONS.length ? (
            <button onClick={next} disabled={!canContinue} className="btn btn-primary h-12 flex-1 text-[14px]">
              Continue <ArrowRight size={16} />
            </button>
          ) : (
            <button onClick={finish} className="btn btn-primary h-12 flex-1 text-[14px]">
              <Sparkles size={16} /> Start {bot.name}
            </button>
          )}
        </div>
        <p className="flex items-center justify-center gap-1.5 text-center text-[10px] text-faint">
          <ShieldCheck size={11} />
          {accountId && accountId !== "simulated"
            ? "Deriv contracts. Risk Guard caps every trade."
            : "Simulated capital only. Nothing is deposited."}
        </p>
      </div>
    </main>
  );
}

function QuestionStep({
  question,
  value,
  onSelect,
}: {
  question: (typeof QUESTIONS)[number];
  value: string | null;
  onSelect: (value: string) => void;
}) {
  return (
    <div>
      <p className="kicker">{question.kicker}</p>
      <h1 className="display mt-3 text-[29px] leading-[1.08] text-white">{question.title}</h1>
      <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">{question.sub}</p>

      <div className="mt-7 space-y-2.5">
        {question.options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              onClick={() => onSelect(option.value)}
              className={cn(
                "flex w-full items-center gap-3.5 rounded-2xl border px-4 py-4 text-left transition-all duration-200",
                selected
                  ? "border-mint/40 bg-mint/[0.07] shadow-[0_0_0_1px_rgba(62,232,169,0.1)]"
                  : "border-white/[0.07] bg-white/[0.025] hover:border-white/15"
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border transition-colors",
                  selected ? "border-mint bg-mint" : "border-white/20"
                )}
              >
                {selected ? <Check size={11} className="text-[#03221a]" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium text-white">{option.label}</span>
                <span className="mt-0.5 block text-[11px] text-muted">{option.detail}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CapitalStep({ capital, onSelect }: { capital: number; onSelect: (value: number) => void }) {
  return (
    <div>
      <p className="kicker">Question 4 · capital</p>
      <h1 className="display mt-3 text-[29px] leading-[1.08] text-white">What should we practice with?</h1>
      <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
        Pick a simulated starting balance. It sets your dashboard, Risk Guard thresholds and how the
        curve grows. No real deposit.
      </p>

      <div className="mt-7 grid grid-cols-2 gap-2.5">
        {CAPITALS.map((amount) => {
          const selected = capital === amount;
          return (
            <button
              key={amount}
              onClick={() => onSelect(amount)}
              className={cn(
                "relative rounded-2xl border px-4 py-4 text-left transition-all duration-200",
                selected
                  ? "border-mint/40 bg-mint/[0.07] shadow-[0_0_0_1px_rgba(62,232,169,0.1)]"
                  : "border-white/[0.07] bg-white/[0.025] hover:border-white/15"
              )}
            >
              <span className="num block text-[21px] font-semibold text-white">
                {money(amount, "USD").replace(".00", "")}
              </span>
              <span className="mt-0.5 block text-[9.5px] uppercase tracking-[0.12em] text-faint">
                simulated
              </span>
              {selected ? (
                <span className="absolute right-3 top-3 grid size-4 place-items-center rounded-full bg-mint text-[#03221a]">
                  <Check size={10} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-5 rounded-2xl border border-violet/20 bg-violet/[0.06] p-4">
        <p className="flex items-center gap-2 text-[11.5px] font-medium text-[#c4baff]">
          <ShieldCheck size={14} /> A note from Risk Guard
        </p>
        <p className="mt-1.5 pl-[22px] text-[11px] leading-relaxed text-muted">
          At this balance, a bot can never risk more than {money(capital * 0.02, "USD")} on a single
          trade. Sizing shrinks automatically if things go sideways.
        </p>
      </div>
    </div>
  );
}
