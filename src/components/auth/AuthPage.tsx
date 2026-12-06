"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Eye, EyeOff, Loader2, Moon, Sparkles } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { BotGlyph } from "@/components/ui/BotGlyph";
import { Sparkline } from "@/components/ui/Sparkline";
import { getBot } from "@/lib/bots";
import { useToast } from "@/components/ui/Toast";


export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = () => {
    router.push("/app");
    router.refresh();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isSignup ? { name, email, password } : { email, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Something went wrong.");
        return;
      }
      go();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const demo = async () => {
    setDemoLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/demo", { method: "POST" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(payload.error ?? "Could not start the demo.");
        return;
      }
      toast.success("Demo ready", "Three bots are already on watch.");
      go();
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.06] p-12 lg:flex">
        <div
          className="pointer-events-none absolute -left-32 top-1/4 size-[520px] rounded-full blur-[120px]"
          style={{ background: "radial-gradient(circle, rgba(215,243,106,0.16), transparent 65%)" }}
        />
        <div
          className="pointer-events-none absolute -right-24 bottom-0 size-[420px] rounded-full blur-[110px]"
          style={{ background: "radial-gradient(circle, rgba(184,168,255,0.15), transparent 65%)" }}
        />
        <Link href="/">
          <Logo size={34} />
        </Link>

        <div className="relative max-w-md">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-muted">
            <Moon size={12} className="text-mint" /> The night shift for your money
          </span>
          <h1 className="display mt-6 max-w-[560px] text-[40px] leading-[0.98] text-white">
            Put your money to work
            <br />
            <span className="serif-accent text-mint-soft">while you sleep.</span>
          </h1>
          <p className="mt-5 text-[14px] leading-relaxed text-muted">
            Five hand-tuned bots trade Deriv&apos;s synthetic markets around the clock. You pick one,
            we handle the rest — including the risk.
          </p>

          <NightPreview />

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-5">
            {[
              ["5", "specialists"],
              ["24/7", "coverage"],
              ["55%", "max size cut"],
            ].map(([value, label]) => (
              <div key={label}>
                <p className="num text-[20px] font-medium text-white">{value}</p>
                <p className="mt-0.5 font-mono text-[7.5px] uppercase tracking-[0.12em] text-faint">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative max-w-sm text-[10px] leading-relaxed text-faint">
          Simulated trading experience using Deriv market data. Not financial advice. Trading carries
          risk — never invest money you can&apos;t afford to lose.
        </p>
      </aside>

      <main className="flex flex-col px-6 pb-10 pt-[calc(var(--safe-top)+22px)] sm:px-10">
        <div className="flex items-center justify-between lg:hidden">
          <Link href="/">
            <Logo size={30} />
          </Link>
          <Link href="/" className="text-[12px] text-muted">
            Home
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <p className="kicker mb-3">{isSignup ? "Start your night shift" : "Welcome back"}</p>
            <h2 className="display text-[32px] leading-tight text-white">
              {isSignup ? "Create your account" : "Sign in to Somnia"}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              {isSignup
                ? "Two minutes to set up. Your first bot can be working tonight."
                : "Your bots kept working while you were away."}
            </p>

            <form onSubmit={submit} className="mt-7 space-y-3.5">
              {isSignup ? (
                <label className="block">
                  <span className="mb-1.5 block pl-1 text-[11px] font-medium text-muted">Full name</span>
                  <input
                    className="field"
                    autoComplete="name"
                    placeholder="Alex Rivers"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    minLength={1}
                    maxLength={60}
                  />
                </label>
              ) : null}

              <label className="block">
                <span className="mb-1.5 block pl-1 text-[11px] font-medium text-muted">Email</span>
                <input
                  className="field"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block pl-1 text-[11px] font-medium text-muted">Password</span>
                <span className="relative block">
                  <input
                    className="field pr-12"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    placeholder={isSignup ? "At least 8 characters" : "Your password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={isSignup ? 8 : 1}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-faint hover:text-white"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </span>
              </label>

              {error ? (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-rose/20 bg-rose/[0.07] px-3 py-2.5 text-[11.5px] leading-relaxed text-rose"
                >
                  {error}
                </motion.p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary h-[52px] w-full text-[14.5px]"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : null}
                {isSignup ? "Create account" : "Sign in"}
                {!loading ? <ArrowRight size={16} /> : null}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/[0.07]" />
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-faint">or</span>
              <span className="h-px flex-1 bg-white/[0.07]" />
            </div>

            <button
              onClick={demo}
              disabled={demoLoading}
              className="btn btn-ghost h-[50px] w-full text-[13px]"
            >
              {demoLoading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Sparkles size={15} className="text-mint" />
              )}
              Explore a live demo
            </button>
            <p className="mt-2 text-center text-[10.5px] leading-relaxed text-faint">
              A fully populated demo account. No email needed.
            </p>

            <div className="mt-7 flex items-center justify-center gap-1.5 text-[12px] text-muted">
              {isSignup ? "Already have an account?" : "New to Somnia?"}
              <Link
                href={isSignup ? "/login" : "/signup"}
                className="font-medium text-white underline decoration-white/25 underline-offset-4 hover:decoration-mint"
              >
                {isSignup ? "Sign in" : "Create one"}
              </Link>
            </div>

            <div className="mt-8 space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
              {["Demo by default, real trading is opt-in", "Stop any bot with one tap"].map(
                (item) => (
                  <p key={item} className="flex items-center gap-2 text-[10.5px] text-faint">
                    <Check size={11} className="text-mint/70" /> {item}
                  </p>
                )
              )}
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}

function NightPreview() {
  const aurora = getBot("aurora")!;
  const zen = getBot("zen")!;
  return (
    <div className="stage mt-9 p-4">
      <div className="flex items-center justify-between">
        <span className="kicker">Tonight / live</span>
        <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-mint">
          <span className="live-dot !size-1" /> on watch
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-4">
        <div>
          <p className="num text-[32px] font-medium leading-none text-white">$1,067.59</p>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.1em] text-mint">+$19.49 while you slept</p>
        </div>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[7.5px] uppercase tracking-[0.1em] text-faint">
          practice
        </span>
      </div>
      <div className="mt-3">
        <Sparkline
          data={[0, 2.4, 4.1, 3.6, 6.8, 8.2, 7.4, 10.6, 12.4, 15.8, 14.9, 18.4, 19.5]}
          height={74}
          strokeWidth={1.7}
          color="#d7f36a"
          showDot
        />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {[
          [aurora, "+$44.33"],
          [zen, "+$13.82"],
        ].map(([bot, pnl]) => {
          const item = bot as typeof aurora;
          return (
            <div key={item.slug} className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
              <BotGlyph bot={item} size={28} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-medium text-white">{item.name}</p>
                <p className="font-mono text-[7px] uppercase tracking-[0.08em] text-faint">running</p>
              </div>
              <p className="num text-[9.5px] text-mint">{pnl as string}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
