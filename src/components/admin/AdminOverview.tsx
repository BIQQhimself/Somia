"use client";

import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Bot,
  Radio,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
} from "lucide-react";
import { Sparkline } from "@/components/ui/Sparkline";
import type { AdminOverview as Overview } from "@/lib/admin-types";
import { cn, compactMoney, initials, money, timeAgo } from "@/lib/utils";
import { Badge, Card, Empty, Pnl, SectionHead, Stat, TableShell, Th, dateTime, pct } from "./AdminUI";

function HealthRow({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.045] py-2 last:border-0">
      <span className="text-[11px] text-muted">{label}</span>
      <span className={cn("font-mono text-[10.5px]", ok === false ? "text-rose" : "text-white")}>{value}</span>
    </div>
  );
}

export function AdminOverview({
  overview,
  onNavigate,
}: {
  overview: Overview;
  onNavigate: (tab: "users" | "trading" | "bots" | "risk" | "audit") => void;
}) {
  const { metrics, health } = overview;
  const lastPnl = overview.series.at(-1)?.pnl ?? 0;
  const signupTotal = overview.series.reduce((sum, item) => sum + item.signups, 0);
  const volumeTotal = overview.series.reduce((sum, item) => sum + item.turnover, 0);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[26px] border border-mint/15 bg-[radial-gradient(circle_at_18%_0%,rgba(215,243,106,0.13),transparent_38%),linear-gradient(135deg,#0c120d,#080b09_62%,#0a0f0c)] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-mint/[0.06] blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-50" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-mint" />
              </span>
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-mint">Live platform pulse</p>
            </div>
            <h2 className="mt-3 max-w-xl text-[28px] font-semibold leading-[0.98] tracking-[-0.045em] text-white sm:text-[38px]">
              Every account, bot and risk event in one room.
            </h2>
            <p className="mt-3 max-w-xl text-[12px] leading-relaxed text-muted">
              Snapshot generated {dateTime(overview.generatedAt)}. Actions are audited. Tokens and secrets never appear here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={health.database === "ok" ? "mint" : "rose"}>
              <span className={cn("h-1.5 w-1.5 rounded-full", health.database === "ok" ? "bg-mint" : "bg-rose")} />
              Database {health.database}
            </Badge>
            <Badge tone={health.derivConnected ? "mint" : "gold"}>
              <Radio size={10} /> Deriv {health.derivConnected ? "socket live" : "socket offline"}
            </Badge>
            <Badge tone="neutral">v{health.activeParameterVersion} engine</Badge>
          </div>
        </div>

        <div className="relative mt-6 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            label="Total accounts"
            value={metrics.users.toLocaleString("en-US")}
            detail={`${metrics.realUsers.toLocaleString("en-US")} real · ${metrics.demoUsers.toLocaleString("en-US")} demo sessions`}
            icon={<Users size={14} />}
          />
          <Stat
            label="Active sessions"
            value={metrics.activeUsers.toLocaleString("en-US")}
            detail={`${metrics.newUsers7d} new accounts in 7 days`}
            icon={<UserRound size={14} />}
            accent="sky"
          />
          <Stat
            label="Running bots"
            value={metrics.activeRuns.toLocaleString("en-US")}
            detail={`${metrics.openTrades} open positions right now`}
            icon={<Bot size={14} />}
            accent="violet"
          />
          <Stat
            label="Client net P&L"
            value={money(metrics.clientPnl, "USD", true)}
            detail={`${money(metrics.turnover)} lifetime turnover`}
            icon={<TrendingUp size={14} />}
            accent={metrics.clientPnl >= 0 ? "mint" : "rose"}
          />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Card>
          <SectionHead
            eyebrow="14 day signal"
            title="Platform activity"
            description="Signups, settled turnover and client P&L from the production ledger."
            action={<Badge tone="mint">{signupTotal} signups · {compactMoney(volumeTotal)} volume</Badge>}
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              {
                label: "New accounts",
                value: `${signupTotal}`,
                detail: "Last 14 days",
                data: overview.series.map((item) => item.signups),
                color: "#d7f36a",
              },
              {
                label: "Settled volume",
                value: compactMoney(volumeTotal),
                detail: "Last 14 days",
                data: overview.series.map((item) => item.turnover),
                color: "#9db8ff",
              },
              {
                label: "Client P&L",
                value: money(overview.series.reduce((sum, item) => sum + item.pnl, 0), "USD", true),
                detail: lastPnl >= 0 ? "Last session green" : "Last session red",
                data: overview.series.map((item) => item.pnl),
                color: lastPnl >= 0 ? "#d7f36a" : "#ff7189",
              },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/[0.06] bg-black/20 p-3">
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-faint">{item.label}</p>
                <p className="mt-1.5 font-mono text-[18px] text-white">{item.value}</p>
                <div className="mt-2 h-12">
                  <Sparkline data={item.data} color={item.color} width={180} height={44} showDot />
                </div>
                <p className="mt-1 text-[9.5px] text-muted">{item.detail}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigate("trading")}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[10.5px] text-white transition hover:border-mint/40 hover:text-mint"
            >
              Open trading desk <ArrowUpRight size={12} />
            </button>
            <button
              onClick={() => onNavigate("risk")}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[10.5px] text-white transition hover:border-mint/40 hover:text-mint"
            >
              Risk controls <ArrowUpRight size={12} />
            </button>
          </div>
          <div className="mt-4 border-t border-white/[0.06] pt-3">
            <div className="grid grid-cols-[1fr_60px_90px_90px] gap-2 pb-1.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-faint">
              <span>Day</span><span className="text-right">Signups</span><span className="text-right">Volume</span><span className="text-right">Client P&L</span>
            </div>
            {overview.series.slice(-5).reverse().map((row) => (
              <div key={row.day} className="grid grid-cols-[1fr_60px_90px_90px] items-center gap-2 border-t border-white/[0.035] py-1.5 text-[10px]">
                <span className="text-muted">{row.label}</span>
                <span className="text-right font-mono text-white">{row.signups}</span>
                <span className="text-right font-mono text-muted">{money(row.turnover)}</span>
                <span className="text-right"><Pnl value={row.pnl} /></span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHead eyebrow="System health" title="Exchange status" />
          <div className="mt-3">
            <HealthRow label="Database" value={health.database === "ok" ? "Connected" : "Unavailable"} ok={health.database === "ok"} />
            <HealthRow label="Market feed" value={health.feedSource} ok={health.feedSource !== "offline"} />
            <HealthRow label="Deriv socket" value={health.derivConnected ? "Connected" : "Offline"} ok={health.derivConnected} />
            <HealthRow label="Open live contracts" value={String(health.openLiveTrades)} />
            <HealthRow label="Practice closed" value={String(health.practiceClosedTrades)} />
            <HealthRow label="Demo closed" value={String(health.demoClosedTrades)} />
            <HealthRow label="Control trades" value={String(health.controlTrades)} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-black/20 p-2.5">
              <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">Win rate</p>
              <p className="mt-1 font-mono text-[15px] text-mint">{pct(metrics.winRate)}</p>
            </div>
            <div className="rounded-xl bg-black/20 p-2.5">
              <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">Deriv links</p>
              <p className="mt-1 font-mono text-[15px] text-white">{metrics.derivConnections}</p>
            </div>
            <div className="rounded-xl bg-black/20 p-2.5">
              <p className="text-[8.5px] uppercase tracking-[0.12em] text-faint">Risk events</p>
              <p className="mt-1 font-mono text-[15px] text-gold">{metrics.riskEvents}</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Card>
          <SectionHead
            eyebrow="Live ledger"
            title="Recent trades"
            description="Newest settled or open positions across every account."
            action={
              <button onClick={() => onNavigate("trading")} className="text-[10.5px] text-mint hover:underline">
                View all
              </button>
            }
          />
          {overview.recentTrades.length ? (
            <TableShell minWidth={720}>
              <thead>
                <tr>
                  <Th>Trade</Th>
                  <Th>Account</Th>
                  <Th>Bot</Th>
                  <Th>Stake</Th>
                  <Th>P&L</Th>
                  <Th>Source</Th>
                  <Th>When</Th>
                </tr>
              </thead>
              <tbody>
                {overview.recentTrades.map((trade) => (
                  <tr key={trade.id} className="transition hover:bg-white/[0.02]">
                    <td className="border-b border-white/[0.045] py-2.5 pr-3">
                      <p className="font-medium text-white">{trade.marketLabel}</p>
                      <p className="mt-0.5 font-mono text-[9px] text-faint">{trade.direction} · {trade.id.slice(0, 12)}</p>
                    </td>
                    <td className="border-b border-white/[0.045] py-2.5 pr-3">
                      <p className="text-white">{trade.userName}</p>
                      <p className="mt-0.5 text-[9.5px] text-faint">{trade.userEmail}</p>
                    </td>
                    <td className="border-b border-white/[0.045] py-2.5 pr-3 text-muted">{trade.botName}</td>
                    <td className="border-b border-white/[0.045] py-2.5 pr-3 font-mono text-muted">{money(trade.stake)}</td>
                    <td className="border-b border-white/[0.045] py-2.5 pr-3"><Pnl value={trade.pnl} /></td>
                    <td className="border-b border-white/[0.045] py-2.5 pr-3">
                      <Badge tone={trade.environment === "real" ? "rose" : trade.environment === "demo" ? "sky" : "neutral"}>
                        {trade.environment}
                      </Badge>
                    </td>
                    <td className="border-b border-white/[0.045] py-2.5 pr-3 text-faint">{timeAgo(trade.openedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          ) : (
            <div className="mt-3"><Empty title="No trades yet" description="Settled and open positions will appear here." /></div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionHead
              eyebrow="Access"
              title="Newest accounts"
              action={<button onClick={() => onNavigate("users")} className="text-[10.5px] text-mint hover:underline">Manage</button>}
            />
            <div className="mt-3 space-y-1.5">
              {overview.recentUsers.map((user) => (
                <button
                  key={user.id}
                  onClick={() => onNavigate("users")}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-white/[0.035]"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] font-mono text-[9px] text-mint">
                    {initials(user.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[11.5px] text-white">{user.name}</span>
                      {user.role !== "user" ? (
                        <Badge tone="gold">{user.role === "super_admin" ? "super admin" : "admin"}</Badge>
                      ) : null}
                      {user.status === "suspended" ? <Badge tone="rose">paused</Badge> : null}
                    </span>
                    <span className="mt-0.5 block truncate text-[9.5px] text-faint">{user.email}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-mono text-[10px] text-muted">{user.activeRuns} bots</span>
                    <span className="mt-0.5 block text-[9px] text-faint">{timeAgo(user.createdAt)}</span>
                  </span>
                </button>
              ))}
              {!overview.recentUsers.length ? <Empty title="No accounts yet" /> : null}
            </div>
          </Card>

          <Card>
            <SectionHead
              eyebrow="Safety"
              title="Risk feed"
              action={<button onClick={() => onNavigate("risk")} className="text-[10.5px] text-mint hover:underline">Controls</button>}
            />
            <div className="mt-3 space-y-2">
              {overview.riskEvents.slice(0, 5).map((event) => (
                <div key={event.id} className="rounded-xl border border-gold/15 bg-gold/[0.04] p-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldAlert size={13} className="mt-0.5 shrink-0 text-gold" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-white">{event.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-relaxed text-muted">{event.body}</p>
                      <p className="mt-1 text-[9px] text-faint">{event.userName} · {timeAgo(event.createdAt)}</p>
                    </div>
                  </div>
                </div>
              ))}
              {!overview.riskEvents.length ? <Empty title="No risk events" description="Drawdown guards and support actions will show here." /> : null}
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <SectionHead
          eyebrow="Roster performance"
          title="Bots across the platform"
          description="All-time closed trades, active runs and win rate for each specialist."
          action={<button onClick={() => onNavigate("bots")} className="text-[10.5px] text-mint hover:underline">Open roster</button>}
        />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
          {overview.bots.map((bot) => (
            <button
              key={bot.slug}
              onClick={() => onNavigate("bots")}
              className="rounded-2xl border border-white/[0.06] bg-black/20 p-3 text-left transition hover:border-mint/25"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-white">{bot.name}</p>
                <Sparkles size={12} className="text-mint/60" />
              </div>
              <p className="mt-1 font-mono text-[17px] text-white">{pct(bot.winRate)}</p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-mint" style={{ width: `${Math.min(100, bot.winRate * 100)}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[9.5px]">
                <span className="text-faint">{bot.activeRuns} live · {bot.trades} trades</span>
                <span className={bot.pnl >= 0 ? "text-mint" : "text-rose"}>{money(bot.pnl, "USD", true)}</span>
              </div>
            </button>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2 text-[10px] text-faint">
        <span><Activity size={11} className="mr-1 inline" /> Admin actions are append-only audited.</span>
        <Link href="/app" className="inline-flex items-center gap-1 text-muted hover:text-mint">
          Open the member app <ArrowUpRight size={11} />
        </Link>
      </div>
    </div>
  );
}
