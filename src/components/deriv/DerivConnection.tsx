"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronRight, KeyRound, Loader2, Lock, RefreshCw, ShieldCheck, Unplug, Wallet } from "lucide-react";
import { useAppData } from "@/components/app/AppDataProvider";
import { DerivLockup, DerivLogo } from "@/components/deriv/DerivLogo";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cn, money } from "@/lib/utils";
import type { DerivDiagnostic } from "@/lib/deriv/types";

const REAL_PHRASE = "ENABLE REAL TRADING";

export function DerivConnection({ highlight }: { highlight?: boolean }) {
  const { data, refresh, disconnectDeriv } = useAppData();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [enableTarget, setEnableTarget] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [diagnostic, setDiagnostic] = useState<{ accountId: string; result: DerivDiagnostic } | null>(null);
  const [token, setToken] = useState("");
  const [appId, setAppId] = useState("");
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("deriv") === "connected") {
      toast.success("Deriv connected", "Demo trading is enabled. Real trading stays off until you confirm.");
      void refresh();
      router.replace("/app/profile");
    } else if (params.get("deriv") === "not_configured") {
      toast.error("Deriv OAuth not configured", "Add the new App ID and redirect URI on the server.");
      router.replace("/app/profile");
    } else if (params.get("deriv_error")) {
      toast.error("Deriv connection didn't finish", "Nothing changed. Try connecting again.");
      router.replace("/app/profile");
    }
  }, [refresh, router, toast]);

  if (!data) return null;
  const deriv = data.deriv;
  const active = deriv.accounts.find((account) => account.accountId === deriv.activeAccountId) ?? null;
  const statusLabel =
    deriv.status === "connected" ? "Connected" :
    deriv.status === "reconnect_required" ? "Reconnect needed" :
    deriv.status === "revoked" ? "Revoked" :
    deriv.status === "error" ? "Needs attention" : "Not connected";

  const sync = async () => {
    setBusy("sync");
    try {
      const response = await fetch("/api/deriv/accounts/sync", { method: "POST", body: "{}" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return toast.error(payload.message ?? "Couldn't refresh accounts");
      await refresh();
      toast.success("Accounts refreshed", "Balances are up to date.");
    } finally { setBusy(null); }
  };

  const connectToken = async () => {
    if (!token.trim()) return;
    setTokenBusy(true);
    setTokenError(null);
    try {
      const response = await fetch("/api/deriv/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), appId: appId.trim() || undefined }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setTokenError(payload.message ?? "Deriv rejected that token.");
        return;
      }
      setToken("");
      setAppId("");
      await refresh();
      toast.success("Deriv connected", "Demo accounts are ready. Real trading stays off until you opt in.");
    } catch {
      setTokenError("Network error. Try again.");
    } finally {
      setTokenBusy(false);
    }
  };

  const makeActive = async (accountId: string) => {
    setBusy(`active:${accountId}`);
    try {
      const response = await fetch(`/api/deriv/accounts/${encodeURIComponent(accountId)}/active`, { method: "POST", body: "{}" });
      if (!response.ok) return toast.error("Couldn't select that account");
      await refresh();
      toast.success("Account selected", "New bots use this account by default.");
    } finally { setBusy(null); }
  };

  const toggleAccount = async (accountId: string, enabled: boolean, confirm?: string) => {
    setBusy(`enable:${accountId}`);
    try {
      const response = await fetch(`/api/deriv/accounts/${encodeURIComponent(accountId)}/enable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, confirm }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { toast.error(payload.message ?? "Couldn't update this account"); return false; }
      await refresh();
      toast.success(enabled ? "Trading enabled" : "Trading paused", enabled ? "This account is available to bots." : "Existing positions still settle on Deriv.");
      return true;
    } finally { setBusy(null); }
  };

  const runDiagnostics = async (accountId: string) => {
    setBusy(`diag:${accountId}`);
    try {
      const response = await fetch("/api/deriv/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId }),
      });
      if (!response.ok) return toast.error("Diagnostics failed");
      setDiagnostic({ accountId, result: (await response.json()) as DerivDiagnostic });
    } finally { setBusy(null); }
  };

  const disconnect = async () => {
    setBusy("disconnect");
    try {
      await disconnectDeriv();
      setDisconnectOpen(false);
      toast.success("Deriv unlinked", "Stored Deriv tokens were deleted.");
    } catch (error) { toast.error((error as Error).message); }
    finally { setBusy(null); }
  };

  return (
    <>
      <section className={cn("card relative overflow-hidden scroll-mt-24 p-5 transition-shadow duration-500 sm:p-6", highlight && "ring-2 ring-mint/40")}>
        <div className="pointer-events-none absolute -right-16 -top-20 size-48 rounded-full bg-[#ff444f]/25 opacity-40 blur-[60px]" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="kicker">Broker</p>
            <h2 className="mt-1.5 text-[15px] font-semibold text-white">Deriv accounts</h2>
          </div>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em]", deriv.status === "connected" ? "text-mint" : deriv.status === "none" ? "text-faint" : "text-gold")}>
            <span className="size-1.5 rounded-full bg-current" /> {statusLabel}
          </span>
        </div>

        {!deriv.accounts.length ? (
          <div className="relative mt-5 rounded-2xl border border-[#ff444f]/15 bg-gradient-to-br from-[#ff444f]/[0.07] via-white/[0.02] to-transparent p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <DerivLockup />
              <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[8.5px] font-semibold uppercase tracking-[0.1em] text-faint">
                <span className="size-1.5 rounded-full bg-white/25" /> Not linked
              </span>
            </div>
            <p className="mt-3 max-w-[380px] text-[11px] leading-relaxed text-muted">
              Paste a Deriv API token to link your account. Demo accounts are enabled automatically;
              real trading stays off until you confirm it.
            </p>
            <label className="mt-4 block">
              <span className="mb-1.5 block pl-1 text-[10px] font-medium text-muted">Deriv API token</span>
              <span className="relative block">
                <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  type="password"
                  value={token}
                  onChange={(event) => {
                    setToken(event.target.value);
                    setTokenError(null);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Paste your token"
                  className="field h-11 pl-9 font-mono text-[11px]"
                />
              </span>
            </label>
            <label className="mt-3 block">
              <span className="mb-1.5 block pl-1 text-[10px] font-medium text-muted">Deriv App ID <span className="text-faint">(from the same app)</span></span>
              <input
                type="text"
                autoCapitalize="off"
                value={appId}
                onChange={(event) => {
                  setAppId(event.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32));
                  setTokenError(null);
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. 34PCV510XlKxHZvUQZjXa"
                className="field h-11 font-mono text-[11px]"
              />
              <span className="mt-1.5 block pl-1 text-[9px] leading-relaxed text-faint">
                PAT tokens are tied to the Deriv application that created them. Leave blank only if the server default matches.
              </span>
            </label>
            {tokenError ? (
              <p className="mt-2 rounded-xl border border-rose/20 bg-rose/[0.07] px-3 py-2 text-[10.5px] leading-relaxed text-rose">
                {tokenError}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => void connectToken()}
              disabled={tokenBusy || !token.trim()}
              className="btn btn-primary mt-3 h-11 w-full text-[12.5px] sm:w-auto sm:px-6"
            >
              {tokenBusy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
              {tokenBusy ? "Checking token…" : "Connect with API token"}
            </button>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[9.5px] text-faint">
              <span className="flex items-center gap-1.5"><Lock size={10} /> Encrypted at rest</span>
              <span className="text-white/15">·</span>
              <a
                href="https://developers.deriv.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 transition-colors hover:text-white"
              >
                Create a PAT with Read + Trade
              </a>
            </div>
            {deriv.configured ? (
              <>
                <div className="my-4 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/[0.07]" />
                  <span className="text-[9px] font-medium uppercase tracking-[0.16em] text-faint">or</span>
                  <span className="h-px flex-1 bg-white/[0.07]" />
                </div>
                <a href="/api/deriv/oauth/start" className="btn btn-ghost h-10 w-full text-[11.5px] sm:w-auto sm:px-5">
                  <Wallet size={13} /> Connect with Deriv OAuth <ChevronRight size={13} />
                </a>
              </>
            ) : null}
          </div>
        ) : (
          <div className="relative mt-5 space-y-2.5">
            {deriv.status !== "connected" ? (
              <div className="rounded-xl border border-gold/20 bg-gold/[0.04] px-3 py-2.5 text-[10.5px] text-gold/90">
                {deriv.status === "reconnect_required" ? "Your Deriv session expired. Reconnect to keep trading." : deriv.lastError || "This connection needs attention."}
                {deriv.authMethod === "pat" ? (
                  <button type="button" onClick={() => setDisconnectOpen(true)} className="ml-2 font-semibold underline underline-offset-2">Replace token</button>
                ) : (
                  <a href="/api/deriv/oauth/start" className="ml-2 font-semibold underline underline-offset-2">Reconnect</a>
                )}
              </div>
            ) : null}
            {deriv.globalKillSwitch ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose/25 bg-rose/[0.05] px-3 py-2.5 text-[10.5px] leading-relaxed text-rose/90">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Platform kill switch is active. No new live orders will be placed.
              </div>
            ) : null}

            {deriv.accounts.map((account) => {
              const isActive = account.accountId === deriv.activeAccountId;
              const real = account.accountType === "real";
              return (
                <div key={account.accountId} className={cn("rounded-2xl border p-3.5 transition-colors", isActive ? "border-mint/25 bg-mint/[0.035]" : "border-white/[0.07] bg-white/[0.025]")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={cn("grid h-10 w-[52px] shrink-0 place-items-center rounded-xl border", real ? "border-gold/20 bg-gold/[0.08]" : "border-[#ff444f]/20 bg-[#ff444f]/[0.07]")}>
                        <DerivLogo className="h-3" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[12.5px] font-medium text-white">{real ? "Real account" : "Demo account"}</p>
                          {isActive ? <span className="rounded-full border border-mint/20 bg-mint/[0.08] px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-mint">Active</span> : null}
                          {!account.enabled ? <span className="rounded-full border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-faint">Off</span> : null}
                        </div>
                        <p className="num mt-0.5 truncate text-[10.5px] text-faint">{account.accountId}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={cn("num text-[17px] font-semibold leading-none", real ? "text-gold" : "text-white")}>{money(account.balance, account.currency)}</p>
                      <p className="mt-1 text-[9px] text-faint">Deriv balance</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3">
                    {!isActive && account.enabled ? (
                      <button type="button" onClick={() => void makeActive(account.accountId)} disabled={busy === `active:${account.accountId}`} className="rounded-full border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 text-[9.5px] font-medium text-muted transition-colors hover:text-white disabled:opacity-40">
                        {busy === `active:${account.accountId}` ? "Selecting…" : "Use for bots"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        if (account.enabled) void toggleAccount(account.accountId, false);
                        else if (real) { setEnableTarget(account.accountId); setConfirmText(""); }
                        else void toggleAccount(account.accountId, true);
                      }}
                      disabled={busy === `enable:${account.accountId}`}
                      className={cn("rounded-full border px-2.5 py-1 text-[9.5px] font-medium transition-colors disabled:opacity-40", account.enabled ? "border-white/[0.09] bg-white/[0.03] text-muted hover:text-white" : real ? "border-gold/30 bg-gold/[0.08] text-gold" : "border-mint/25 bg-mint/[0.07] text-mint")}
                    >
                      {busy === `enable:${account.accountId}` ? "Updating…" : account.enabled ? "Pause trading" : real ? "Enable real trading" : "Enable trading"}
                    </button>
                    <button type="button" onClick={() => void runDiagnostics(account.accountId)} disabled={busy === `diag:${account.accountId}`} className="rounded-full border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 text-[9.5px] font-medium text-muted transition-colors hover:text-white disabled:opacity-40">
                      {busy === `diag:${account.accountId}` ? "Checking…" : "Diagnose"}
                    </button>
                  </div>
                  {diagnostic?.accountId === account.accountId ? (
                    <div className="mt-3 space-y-1.5 rounded-xl border border-white/[0.06] bg-black/20 p-2.5">
                      {diagnostic.result.steps.map((item) => (
                        <p key={item.step} className="flex items-start gap-2 text-[9.5px] leading-relaxed">
                          <span className={cn("mt-0.5 size-1.5 shrink-0 rounded-full", item.ok ? "bg-mint" : "bg-rose")} />
                          <span className="text-muted"><span className="text-white">{item.step}</span> · {item.message}</span>
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="flex items-center gap-1.5 text-[9.5px] text-faint"><ShieldCheck size={11} /> Deriv token encrypted · no withdrawal access</p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => void sync()} disabled={busy === "sync"} className="inline-flex items-center gap-1 text-[10px] text-faint transition-colors hover:text-white disabled:opacity-40">
                  <RefreshCw size={11} className={busy === "sync" ? "animate-spin" : ""} /> Sync
                </button>
                <button type="button" onClick={() => setDisconnectOpen(true)} className="inline-flex items-center gap-1 text-[10px] text-faint transition-colors hover:text-rose/80"><Unplug size={11} /> Disconnect</button>
              </div>
            </div>
            {active ? <p className="text-[9px] text-faint">Bots default to {active.accountType === "real" ? "real" : "demo"} {active.accountId}. You can choose per bot when starting.</p> : null}
          </div>
        )}
      </section>

      <Sheet open={Boolean(enableTarget)} onClose={() => setEnableTarget(null)} title="Enable real-money trading?" description="This is the final switch before a bot can place real contracts.">
        <div className="rounded-2xl border border-gold/20 bg-gold/[0.045] p-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl border border-gold/20 bg-gold/[0.08] text-gold"><ShieldCheck size={15} /></span>
            <div>
              <p className="text-[12px] font-medium text-white">Real account {enableTarget}</p>
              <p className="mt-0.5 text-[10px] text-faint">Risk Guard, stake limits and the kill switch still apply.</p>
            </div>
          </div>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-[10.5px] text-muted">Type {REAL_PHRASE} to confirm</span>
            <input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} className="field h-11 font-mono text-[11px]" placeholder={REAL_PHRASE} autoCapitalize="characters" />
          </label>
        </div>
        <div className="mt-5 flex gap-2.5">
          <button type="button" onClick={() => setEnableTarget(null)} className="btn btn-ghost h-12 flex-1 text-[12.5px]">Keep real off</button>
          <button
            type="button"
            disabled={confirmText !== REAL_PHRASE || busy === `enable:${enableTarget}`}
            onClick={async () => { if (!enableTarget) return; const ok = await toggleAccount(enableTarget, true, confirmText); if (ok) setEnableTarget(null); }}
            className="btn h-12 flex-1 bg-gold text-[12.5px] text-[#1b1407] hover:brightness-105 disabled:opacity-40"
          >
            {busy === `enable:${enableTarget}` ? <Loader2 size={15} className="animate-spin" /> : "Enable real trading"}
          </button>
        </div>
      </Sheet>

      <Sheet open={disconnectOpen} onClose={() => setDisconnectOpen(false)} title="Disconnect Deriv?" description="Stored OAuth tokens and linked account metadata will be deleted." footer={
        <div className="flex gap-2.5">
          <button type="button" onClick={() => setDisconnectOpen(false)} className="btn btn-ghost h-12 flex-1 text-[12.5px]">Keep connected</button>
          <button type="button" onClick={() => void disconnect()} disabled={busy === "disconnect"} className="btn btn-danger h-12 flex-1 text-[12.5px]">{busy === "disconnect" ? "Disconnecting…" : "Disconnect"}</button>
        </div>
      }>
        <p className="flex items-start gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-[10.5px] leading-relaxed text-faint">
          <Check size={12} className="mt-0.5 shrink-0 text-mint/80" /> Open Deriv contracts stay on Deriv and settle there. Somnia stops placing new live orders immediately.
        </p>
      </Sheet>
    </>
  );
}
