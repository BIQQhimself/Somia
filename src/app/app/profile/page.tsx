"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Check,
  ChevronRight,
  Download,
  Flame,
  Loader2,
  LogOut,
  Lock,
  Share,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { DerivConnection } from "@/components/deriv/DerivConnection";
import { RiskSettingsCard } from "@/components/account/RiskSettingsCard";
import { BadgeIcon } from "@/components/ui/BadgeIcon";
import { useToast } from "@/components/ui/Toast";
import { BADGES } from "@/lib/gamification";
import { cn, initials, money } from "@/lib/utils";

type PushState = "unknown" | "unsupported" | "denied" | "off" | "on" | "working";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

const SETUP_LABELS: Record<string, string> = {
  new: "New to trading",
  some: "A little experience",
  experienced: "Experienced",
  grow: "Grow my savings",
  income: "Extra income",
  learn: "Learn trading",
};

function setupLabel(value?: string | null) {
  if (!value) return "—";
  return SETUP_LABELS[value.toLowerCase()] ?? value;
}

export default function ProfilePage() {
  const { data, refresh } = useAppData();
  const router = useRouter();
  const toast = useToast();

  const [pushState, setPushState] = useState<PushState>("unknown");
  const [pushBusy, setPushBusy] = useState(false);
  const [ios, setIos] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [installable, setInstallable] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const derivRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    );
    const checkPrompt = () => setInstallable(Boolean(window.__somniaInstallPrompt));
    checkPrompt();
    const installed = () => setStandalone(true);
    window.addEventListener("somnia:installable", checkPrompt);
    window.addEventListener("somnia:installed", installed);
    return () => {
      window.removeEventListener("somnia:installable", checkPrompt);
      window.removeEventListener("somnia:installed", installed);
    };
  }, []);

  useEffect(() => {
    if (!window.location.search.includes("connect=1")) return;
    setHighlight(true);
    const timer = setTimeout(() => {
      derivRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 300);
    const clear = setTimeout(() => setHighlight(false), 5000);
    return () => {
      clearTimeout(timer);
      clearTimeout(clear);
    };
  }, []);

  useEffect(() => {
    const detect = async () => {
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setPushState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setPushState("denied");
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      setPushState(subscription ? "on" : "off");
    };
    void detect();
  }, []);

  if (!data) return null;

  const stats = data.stats;
  const profile = data.profile;
  const pushOn = pushState === "on";

  const enablePush = async () => {
    setPushBusy(true);
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        setPushState("unsupported");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushState(permission === "denied" ? "denied" : "off");
        toast.error("Notifications blocked", "Enable them for Somnia in your device settings.");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const keyResponse = await fetch("/api/push/key");
      if (!keyResponse.ok) {
        toast.error("Push is not configured", "Missing VAPID keys on the server.");
        return;
      }
      const { publicKey } = (await keyResponse.json()) as { publicKey: string };
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!response.ok) {
        toast.error("Could not save your subscription");
        return;
      }
      setPushState("on");
      await refresh();
      toast.success("Notifications on", "We'll ping you when a bot wins or needs a nudge.");
    } catch {
      toast.error("Could not enable notifications");
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setPushState("off");
      await refresh();
      toast.success("Notifications paused");
    } catch {
      toast.error("Could not change notifications");
    } finally {
      setPushBusy(false);
    }
  };

  const sendTest = async () => {
    setPushBusy(true);
    try {
      const response = await fetch("/api/push/test", { method: "POST" });
      if (!response.ok) {
        toast.error("Test push failed", "Try re-enabling notifications.");
        return;
      }
      toast.success("Test sent", "Check your notification center.");
    } finally {
      setPushBusy(false);
    }
  };

  const install = async () => {
    const prompt = window.__somniaInstallPrompt;
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice;
      window.__somniaInstallPrompt = undefined;
      setInstallable(false);
      return;
    }
    toast.push({
      kind: "info",
      title: "Add to Home Screen",
      body: "Open Share in Safari, then choose Add to Home Screen.",
    });
  };

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const roi = stats.startingBalance ? (stats.totalPnl / stats.startingBalance) * 100 : 0;
  const activeDeriv = data.deriv.accounts.find((item) => item.accountId === data.deriv.activeAccountId);
  const currency = activeDeriv?.currency ?? "USD";

  return (
    <div className="space-y-9">
      <header className="flex flex-col gap-6 border-b border-white/[0.07] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-5">
          <span className="relative grid size-[76px] place-items-center rounded-[26px] border border-white/10 bg-[linear-gradient(145deg,rgba(215,243,106,0.32),rgba(184,168,255,0.26))] text-[21px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
            {initials(data.user.name)}
            <span className="absolute -bottom-1.5 -right-1.5 grid size-6 place-items-center rounded-full border-2 border-[#06070b] bg-mint text-[#12160a]">
              <Check size={12} strokeWidth={3} />
            </span>
          </span>
          <div>
            <p className="kicker mb-2">Control room / account</p>
            <h1 className="display text-[32px] leading-none text-white sm:text-[38px]">{data.user.name}</h1>
            <p className="mt-2 text-[12px] text-muted">{data.user.email}</p>
            <p className="mt-2 flex items-center gap-2 font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
              <span className="live-dot !size-1" />
              {activeDeriv ? `Deriv ${activeDeriv.accountType} / ${activeDeriv.accountId}` : "Practice mode"}
            </p>
          </div>
        </div>
        <button onClick={signOut} className="btn btn-ghost h-10 self-start px-4 text-[12px] sm:self-auto">
          <LogOut size={14} /> Sign out
        </button>
      </header>

      <section className="border-y border-white/[0.07]">
        <div className="grid grid-cols-2 sm:grid-cols-4">
          <div className="border-b border-r border-white/[0.07] px-4 py-4 sm:border-b-0 sm:px-5">
            <p className="kicker">Balance</p>
            <p className="num mt-2 text-[21px] font-medium text-white">{money(stats.balance, currency)}</p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
              {activeDeriv ? `Deriv ${activeDeriv.accountType}` : "simulated"}
            </p>
          </div>
          <div className="border-b border-white/[0.07] px-4 py-4 sm:border-b-0 sm:border-r sm:px-5">
            <p className="kicker">All-time</p>
            <p className={cn("num mt-2 text-[21px] font-medium", stats.totalPnl >= 0 ? "text-mint" : "text-rose")}>
              {money(stats.totalPnl, currency, true)}
            </p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
              {roi >= 0 ? "+" : ""}{roi.toFixed(1)}% return
            </p>
          </div>
          <div className="border-r border-white/[0.07] px-4 py-4 sm:px-5">
            <p className="kicker">Started with</p>
            <p className="num mt-2 text-[21px] font-medium text-white">{money(stats.startingBalance, currency)}</p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
              {activeDeriv ? "estimated" : "practice capital"}
            </p>
          </div>
          <div className="px-4 py-4 sm:px-5">
            <p className="kicker">Streak</p>
            <p className="num mt-2 flex items-center gap-1.5 text-[21px] font-medium text-white">
              {stats.streak} <Flame size={14} className="text-gold" />
            </p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">longest {profile.longestStreak}</p>
          </div>
        </div>
      </section>

      <RiskSettingsCard />

      <div ref={derivRef}>
        <DerivConnection highlight={highlight} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[#cfd5df]">
                <BellRing size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-white">Notifications</h2>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                  Wins, guard triggers and gentle nudges.
                </p>
              </div>
            </div>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em]",
                pushOn
                  ? "border-mint/20 bg-mint/[0.08] text-mint"
                  : "border-white/10 bg-white/[0.04] text-faint"
              )}
            >
              {pushOn ? "On" : "Off"}
            </span>
          </div>

          {pushState === "unsupported" ? (
            <p className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-[10.5px] leading-relaxed text-faint">
              This browser doesn&apos;t support push notifications. Open Somnia in Safari on iOS 16.4+
              after adding it to your Home Screen.
            </p>
          ) : pushState === "denied" ? (
            <p className="mt-4 rounded-xl border border-rose/20 bg-rose/[0.05] p-3 text-[10.5px] leading-relaxed text-rose/80">
              Notifications are blocked for this site. Enable them in Settings → Somnia.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {pushOn ? (
                <>
                  <button
                    onClick={disablePush}
                    disabled={pushBusy}
                    className="btn btn-ghost h-9 px-4 text-[11.5px]"
                  >
                    Pause
                  </button>
                  <button
                    onClick={sendTest}
                    disabled={pushBusy}
                    className="btn btn-ghost h-9 px-4 text-[11.5px]"
                  >
                    {pushBusy ? <Loader2 size={13} className="animate-spin" /> : <BellRing size={13} />}
                    Send test
                  </button>
                </>
              ) : (
                <button
                  onClick={enablePush}
                  disabled={pushBusy || pushState === "unknown"}
                  className="btn btn-primary h-9 px-4 text-[11.5px]"
                >
                  {pushBusy ? <Loader2 size={13} className="animate-spin" /> : <BellRing size={13} />}
                  Enable notifications
                </button>
              )}
            </div>
          )}
          {ios && !standalone ? (
            <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-gold/80">
              <Share size={11} className="mt-0.5 shrink-0" />
              On iPhone, add Somnia to your Home Screen first — then push notifications work like a
              native app.
            </p>
          ) : null}
        </section>

        <section className="card p-5">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[#cfd5df]">
                <Smartphone size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-white">Somnia on your iPhone</h2>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                  Full-screen, offline-ready, home-screen native.
                </p>
              </div>
            </div>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em]",
                standalone
                  ? "border-mint/20 bg-mint/[0.08] text-mint"
                  : "border-white/10 bg-white/[0.04] text-faint"
              )}
            >
              {standalone ? "Installed" : "Browser"}
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[10.5px] leading-relaxed text-faint">
              {standalone
                ? "You're using the installed app. Close all tabs and it will still be here."
                : installable
                  ? "Add Somnia to your home screen in one tap."
                  : "Use Share → Add to Home Screen in Safari."}
            </p>
            {!standalone ? (
              <button onClick={install} className="btn btn-primary h-9 shrink-0 px-4 text-[11.5px]">
                <Download size={13} /> Install
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-mint/10 px-2.5 py-1 text-[10px] font-medium text-mint">
                <Check size={11} /> Ready
              </span>
            )}
          </div>
        </section>
      </div>

      <section>
        <div className="flex flex-col gap-3 border-b border-white/[0.07] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="kicker">Trophy case</p>
            <h2 className="display mt-2 text-[24px] font-semibold text-white">
              {profile.badges.length} of {BADGES.length} unlocked
            </h2>
          </div>
          <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">One more milestone tonight?</span>
        </div>

        <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
          {BADGES.map((badge) => {
            const has = profile.badges.includes(badge.id);
            return (
              <div key={badge.id} className="flex items-start gap-3 border-b border-white/[0.06] py-4">
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-full border",
                    has ? "" : "border-white/[0.06] bg-white/[0.015] text-white/15"
                  )}
                  style={
                    has
                      ? {
                          background: `${badge.accent}18`,
                          color: badge.accent,
                          borderColor: `${badge.accent}35`,
                        }
                      : undefined
                  }
                >
                  {has ? <BadgeIcon badge={badge} size={17} /> : <Lock size={13} />}
                </span>
                <div className="min-w-0">
                  <p className={cn("text-[12px] font-medium", has ? "text-white" : "text-white/30")}>{badge.name}</p>
                  <p className="mt-1 text-[9.5px] leading-relaxed text-faint">{badge.description}</p>
                </div>
                {has ? <span className="ml-auto mt-1 size-1.5 shrink-0 rounded-full bg-mint" /> : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="kicker">Your setup</p>
            <h2 className="mt-1.5 text-[14px] font-semibold text-white">Tuned to how you answered</h2>
          </div>
          <Link
            href="/app/bots"
            className="flex items-center gap-1 text-[11px] text-muted transition-colors hover:text-white"
          >
            Fine-tune a bot <ChevronRight size={12} />
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Experience", setupLabel(profile.experience)],
            ["Goal", setupLabel(profile.goal)],
            ["Comfort", profile.riskComfort ?? "—"],
            [activeDeriv ? "Deriv balance" : "Capital", money(activeDeriv?.balance ?? profile.capital, currency)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-white/[0.05] bg-white/[0.025] px-3 py-2.5">
              <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">{label}</p>
              <p className="mt-1 truncate text-[11.5px] text-white">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-mint/15 bg-mint/[0.04] p-3">
          <ShieldCheck size={13} className="mt-0.5 shrink-0 text-mint" />
          <p className="text-[10.5px] leading-relaxed text-muted">
            Risk Guard has been tuned to your comfort level. It adjusts per bot, so a bold bot can never
            override your overall protection.
          </p>
        </div>
      </section>

      <div className="flex flex-col items-center gap-3 pb-2">
        <button onClick={signOut} className="btn btn-ghost h-10 px-5 text-[12px] text-rose/80 hover:text-rose">
          <LogOut size={14} /> Sign out of Somnia
        </button>
        <p className="max-w-xl text-center text-[10px] leading-relaxed text-faint">
          Demo trading is the default. Real-money execution is opt-in through your connected Deriv
          account. Tokens are encrypted and never shown to the browser. Nothing here is financial
          advice.
        </p>
      </div>
    </div>
  );
}
