"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Bot,
  Gauge,
  LayoutDashboard,
  Loader2,
  LogOut,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { LogoMark } from "@/components/ui/Logo";
import type { AdminOverview } from "@/lib/admin-types";
import { cn, initials } from "@/lib/utils";
import { AdminAudit } from "./AdminAudit";
import { AdminBots } from "./AdminBots";
import { AdminOverview as OverviewView } from "./AdminOverview";
import { AdminRisk } from "./AdminRisk";
import { AdminTrading } from "./AdminTrading";
import { AdminUsers } from "./AdminUsers";
import { Badge, Button, Card, SectionHead } from "./AdminUI";
import { adminFetch, errorText } from "./client";

type Tab = "overview" | "users" | "trading" | "bots" | "risk" | "audit";

const NAV: Array<{ id: Tab; label: string; hint: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", hint: "Platform pulse", icon: LayoutDashboard },
  { id: "users", label: "Users", hint: "Accounts & access", icon: Users },
  { id: "trading", label: "Trading desk", hint: "Runs & positions", icon: Activity },
  { id: "bots", label: "Bots", hint: "Roster performance", icon: Bot },
  { id: "risk", label: "Risk & controls", hint: "Switches & settings", icon: ShieldAlert },
  { id: "audit", label: "Audit log", hint: "Every action", icon: ScrollText },
];

const COPY: Record<Tab, { eyebrow: string; title: string; description: string }> = {
  overview: {
    eyebrow: "Control room",
    title: "Platform overview",
    description: "Accounts, bot activity, client P&L and system health at a glance.",
  },
  users: {
    eyebrow: "People",
    title: "Users & access",
    description: "Manage accounts, reset access, adjust practice balances and intervene safely.",
  },
  trading: {
    eyebrow: "Execution",
    title: "Trading desk",
    description: "Every run and position. Stop a bot or settle an open trade when support needs to act.",
  },
  bots: {
    eyebrow: "Roster",
    title: "Bot performance",
    description: "Platform-wide performance for the five specialists and global bot switches.",
  },
  risk: {
    eyebrow: "Guardrails",
    title: "Risk & platform controls",
    description: "Signup posture, maintenance messaging, kill switches, parameter governance and the measured edge gate.",
  },
  audit: {
    eyebrow: "Accountability",
    title: "Audit log",
    description: "An append-only record of admin actions across the platform.",
  },
};

export function AdminPanel({ adminEmail, adminName }: { adminEmail: string; adminName: string }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await adminFetch<AdminOverview>("/api/admin/overview");
      setOverview(data);
      setError("");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const changed = useCallback(() => {
    void loadOverview(true);
  }, [loadOverview]);

  async function signOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  }

  const copy = COPY[tab];

  return (
    <div className="min-h-dvh bg-[#050807] text-white">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col border-r border-white/[0.065] bg-[#070b08]/95 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/admin" className="flex items-center gap-2.5 px-1">
          <LogoMark size={30} />
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.02em]">somnia</p>
            <p className="text-[8px] font-semibold uppercase tracking-[0.2em] text-mint">admin console</p>
          </div>
        </Link>

        <div className="mt-7 flex items-center gap-2 rounded-xl border border-mint/15 bg-mint/[0.04] px-2.5 py-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-mint" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-mint">Production</p>
            <p className="truncate text-[9px] text-muted">{overview ? `${overview.metrics.users} accounts · ${overview.metrics.activeRuns} bots live` : "Connecting…"}</p>
          </div>
        </div>

        <nav className="mt-6 space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  "group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition",
                  active ? "bg-mint/[0.09] text-white" : "text-muted hover:bg-white/[0.035] hover:text-white"
                )}
              >
                <span className={cn("grid h-8 w-8 place-items-center rounded-lg border", active ? "border-mint/25 bg-mint/[0.1] text-mint" : "border-white/[0.07] bg-white/[0.025] text-faint group-hover:text-white")}>
                  <Icon size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11.5px] font-medium">{item.label}</span>
                  <span className={cn("block text-[8.5px]", active ? "text-mint/70" : "text-faint")}>{item.hint}</span>
                </span>
                {active ? <span className="h-1.5 w-1.5 rounded-full bg-mint shadow-[0_0_8px_rgba(215,243,106,0.7)]" /> : null}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-2">
          <Link href="/app" className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-2.5 text-[10.5px] text-muted transition hover:border-mint/25 hover:text-mint">
            Open member app <ArrowUpRight size={12} />
          </Link>
          <div className="rounded-xl border border-white/[0.06] bg-black/20 p-2.5">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.05] font-mono text-[8px] text-mint">{initials(adminName)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] text-white">{adminName}</p>
                <p className="truncate text-[8.5px] text-faint">{adminEmail}</p>
              </div>
              <button onClick={() => void signOut()} className="text-faint hover:text-rose" aria-label="Sign out">
                <LogOut size={13} />
              </button>
            </div>
          </div>
          <p className="px-1 text-[8px] leading-relaxed text-faint">Admin actions are audited. Never share tokens or temporary passwords over public channels.</p>
        </div>
      </aside>

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#050807]/90 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <LogoMark size={28} />
              <div>
                <p className="text-[13px] font-semibold">somnia</p>
                <p className="text-[8px] uppercase tracking-[0.16em] text-mint">admin</p>
              </div>
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              <p className="text-[9px] uppercase tracking-[0.16em] text-faint">Somnia / Admin</p>
              <span className="text-faint">/</span>
              <p className="text-[10px] text-white">{copy.title}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button tone="ghost" onClick={() => void loadOverview(true)} loading={refreshing}><RefreshCw size={12} /> <span className="hidden sm:inline">Refresh</span></Button>
              <Link href="/app" className="hidden h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 text-[10.5px] font-semibold text-white transition hover:bg-white/[0.1] sm:inline-flex">
                Member app <ArrowUpRight size={12} />
              </Link>
              <button onClick={() => void signOut()} className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-muted hover:text-rose lg:hidden" aria-label="Sign out">
                <LogOut size={14} />
              </button>
            </div>
          </div>

          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[9.5px] font-medium transition",
                    tab === item.id ? "border-mint/25 bg-mint/[0.09] text-mint" : "border-white/[0.07] text-muted"
                  )}
                >
                  <Icon size={12} /> {item.label}
                </button>
              );
            })}
          </div>
        </header>

        <main className="px-4 pb-14 pt-5 sm:px-6 lg:px-8 lg:pt-7">
          <div className="mx-auto max-w-[1440px]">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-mint">{copy.eyebrow}</p>
                <h1 className="mt-1 text-[25px] font-semibold tracking-[-0.035em] text-white sm:text-[31px]">{copy.title}</h1>
                <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted">{copy.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="neutral"><Sparkles size={10} /> {overview ? `updated ${new Date(overview.generatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : "connecting"}</Badge>
                <Badge tone="mint"><Gauge size={10} /> audited</Badge>
              </div>
            </div>

            {error ? (
              <Card className="mb-4 border-rose/20 bg-rose/[0.04]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-medium text-rose">Admin data could not be loaded</p>
                    <p className="mt-0.5 text-[10.5px] text-muted">{error}</p>
                  </div>
                  <Button tone="ghost" onClick={() => void loadOverview()}>Retry</Button>
                </div>
              </Card>
            ) : null}

            {loading && !overview ? (
              <div className="grid gap-4">
                <Card className="h-48 animate-pulse bg-white/[0.025]" />
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {Array.from({ length: 4 }).map((_, index) => <Card key={index} className="h-24 animate-pulse bg-white/[0.025]" />)}
                </div>
              </div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
                >
                  {tab === "overview" && overview ? <OverviewView overview={overview} onNavigate={(next) => setTab(next)} /> : null}
                  {tab === "users" ? <AdminUsers onChanged={changed} /> : null}
                  {tab === "trading" ? <AdminTrading onChanged={changed} /> : null}
                  {tab === "bots" && overview ? <AdminBots overview={overview} onChanged={changed} /> : null}
                  {tab === "risk" && overview ? <AdminRisk overview={overview} onChanged={changed} /> : null}
                  {tab === "audit" ? <AdminAudit /> : null}
                  {(tab === "bots" || tab === "risk") && !overview ? (
                    <Card><SectionHead title="Loading controls" description="Fetching the latest platform snapshot." /><div className="mt-4 grid place-items-center py-10"><Loader2 size={18} className="animate-spin text-mint" /></div></Card>
                  ) : null}
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
