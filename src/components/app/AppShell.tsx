"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bell,
  Bot,
  ChevronRight,
  House,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Trophy,
  UserRound,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { ModeBadge } from "@/components/deriv/ModeBadge";
import { Sheet } from "@/components/ui/Sheet";
import { useAppData } from "@/components/app/AppDataProvider";
import { cn, initials, money, timeAgo } from "@/lib/utils";

const NAV = [
  { href: "/app", label: "Home", icon: House },
  { href: "/app/bots", label: "Bots", icon: Bot },
  { href: "/app/activity", label: "Activity", icon: Activity },
  { href: "/app/profile", label: "Profile", icon: UserRound },
];

const NOTIFICATION_TONES: Record<string, { icon: typeof Sparkles; color: string; bg: string }> = {
  risk: { icon: ShieldAlert, color: "#b9adff", bg: "rgba(143,125,255,0.14)" },
  badge: { icon: Trophy, color: "#f2c46d", bg: "rgba(242,196,109,0.14)" },
  win: { icon: TrendingUp, color: "#3ee8a9", bg: "rgba(62,232,169,0.14)" },
  started: { icon: Bot, color: "#6cc6ff", bg: "rgba(108,198,255,0.14)" },
  stopped: { icon: Bot, color: "#8b93a3", bg: "rgba(255,255,255,0.06)" },
  streak: { icon: Sparkles, color: "#f2c46d", bg: "rgba(242,196,109,0.14)" },
  welcome: { icon: Sparkles, color: "#3ee8a9", bg: "rgba(62,232,169,0.14)" },
};

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data, refreshing, markNotificationsRead } = useAppData();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const unread = data?.unread ?? 0;

  useEffect(() => {
    if (!notificationsOpen) return;
    const timer = setTimeout(() => {
      if ((data?.unread ?? 0) > 0) void markNotificationsRead();
    }, 900);
    return () => clearTimeout(timer);
  }, [notificationsOpen, data?.unread, markNotificationsRead]);

  return (
    <div className="min-h-dvh">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] overflow-hidden">
        <AnimatePresence>
          {refreshing ? (
            <motion.div
              className="h-full w-1/3 bg-gradient-to-r from-transparent via-mint to-transparent"
              initial={{ x: "-100%" }}
              animate={{ x: "300%" }}
              exit={{ opacity: 0 }}
              transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
            />
          ) : null}
        </AnimatePresence>
      </div>

      <DesktopSidebar pathname={pathname} onOpenNotifications={() => setNotificationsOpen(true)} unread={unread} />

      <div className="lg:pl-[252px]">
        <MobileHeader onOpenNotifications={() => setNotificationsOpen(true)} unread={unread} />

        <main className="mx-auto w-full max-w-[1180px] px-5 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+34px)] pt-2 lg:px-10 lg:pb-16 lg:pt-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <BottomTabs pathname={pathname} />
      <NotificationSheet
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onRead={() => void markNotificationsRead()}
      />
    </div>
  );
}

function DesktopSidebar({
  pathname,
  onOpenNotifications,
  unread,
}: {
  pathname: string;
  onOpenNotifications: () => void;
  unread: number;
}) {
  const { data } = useAppData();
  const todayPnl = data?.stats.todayPnl ?? 0;
  const active = data?.stats.activeCount ?? 0;
  const activeDeriv = data?.deriv.accounts.find((account) => account.accountId === data.deriv.activeAccountId);
  const activeMode = activeDeriv?.accountType === "real" ? "real" : data?.account?.activeMode ?? "practice";

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col border-r border-white/[0.06] bg-[#07090d]/80 px-5 pb-6 pt-7 backdrop-blur-2xl lg:flex">
      <Link href="/app" className="mb-5 flex items-center gap-2.5 px-1">
        <LogoMark size={34} />
        <div>
          <Wordmark className="block text-[17px]" />
          <span className="block text-[9px] font-medium uppercase tracking-[0.22em] text-faint">night shift</span>
        </div>
      </Link>

      <div className="mb-7 flex items-center gap-2 px-1">
        <ModeBadge mode={activeMode} size="sm" />
        <span className="text-[9px] uppercase tracking-[0.14em] text-faint">
          {activeDeriv ? `Deriv ${activeDeriv.accountType}` : data?.account?.mode === "deriv" ? "Deriv linked" : "Simulated funds"}
        </span>
      </div>

      <nav className="space-y-1.5">
        {NAV.map((item) => {
          const isActive = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex h-11 items-center gap-3 rounded-2xl px-3 text-[13.5px] font-medium transition-colors",
                isActive ? "text-white" : "text-muted hover:text-white"
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-2xl border border-white/[0.09] bg-white/[0.055]"
                  transition={{ type: "spring", stiffness: 400, damping: 36 }}
                />
              ) : null}
              <item.icon size={17} className="relative" strokeWidth={isActive ? 2 : 1.7} />
              <span className="relative">{item.label}</span>
              {isActive ? <span className="relative ml-auto size-1.5 rounded-full bg-mint" /> : null}
            </Link>
          );
        })}
      </nav>

      <div className="my-7 h-px bg-white/[0.06]" />

      <button
        onClick={onOpenNotifications}
        className="flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-[13.5px] font-medium text-muted transition-colors hover:text-white"
      >
        <Bell size={17} strokeWidth={1.7} />
        Updates
        {unread > 0 ? (
          <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-mint px-1 text-[10px] font-bold text-[#03221a]">
            {unread}
          </span>
        ) : null}
      </button>

      <div className="mt-auto space-y-3">
        <div className="card overflow-hidden p-4">
          <div className="flex items-center justify-between">
            <span className="kicker">Today</span>
            <span className="inline-flex items-center gap-1.5 text-[10px] text-muted">
              <span className="live-dot !size-1.5" /> {active} on watch
            </span>
          </div>
          <p
            className={cn(
              "num mt-2 text-[25px] font-semibold",
              todayPnl >= 0 ? "text-white" : "text-rose"
            )}
          >
            {money(todayPnl, "USD", true)}
          </p>
          <div className="mt-3 h-9">
            <SparkBars />
          </div>
        </div>

        <Link
          href="/app/bots"
          className="btn btn-primary h-11 w-full text-[13px]"
        >
          <Bot size={16} /> Start a bot
        </Link>

        <Link
          href="/app/profile"
          className="flex items-center gap-3 rounded-2xl px-1 py-2 transition-colors hover:bg-white/[0.03]"
        >
          <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-mint/25 to-violet/25 text-[11px] font-semibold text-white ring-1 ring-white/10">
            {initials(data?.user.name ?? "S")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-medium text-white">
              {data?.user.name}
            </span>
            <span className="flex items-center gap-1.5 truncate text-[10.5px] text-faint">
              {activeDeriv ? (
                <>
                  <span className={cn("size-1.5 rounded-full", activeDeriv.accountType === "real" ? "bg-gold" : "bg-mint")} />
                  Deriv {activeDeriv.accountType === "real" ? "real" : "demo"} · {activeDeriv.accountId}
                </>
              ) : data?.account?.mode === "deriv" ? (
                <>
                  <span className={cn("size-1.5 rounded-full", data.account.activeMode === "real" ? "bg-gold" : "bg-mint")} />
                  {data.account.activeMode === "real" ? "Real" : "Practice"} · {data.account.loginid}
                </>
              ) : (
                <>
                  <span className="size-1.5 rounded-full bg-mint" /> Practice mode
                </>
              )}
            </span>
          </span>
          <ChevronRight size={14} className="text-faint" />
        </Link>
      </div>
    </aside>
  );
}

function SparkBars() {
  const heights = [30, 42, 26, 55, 38, 66, 48];
  return (
    <div className="flex h-full items-end gap-1.5">
      {heights.map((height, index) => (
        <span
          key={index}
          className="flex-1 rounded-sm"
          style={{
            height: `${height}%`,
            background:
              index === heights.length - 1
                ? "linear-gradient(180deg,#6cf3c4,#23c78d)"
                : "rgba(255,255,255,0.09)",
          }}
        />
      ))}
    </div>
  );
}

function MobileHeader({
  onOpenNotifications,
  unread,
}: {
  onOpenNotifications: () => void;
  unread: number;
}) {
  const { data } = useAppData();
  const activeDeriv = data?.deriv.accounts.find((account) => account.accountId === data.deriv.activeAccountId);
  const activeMode = activeDeriv?.accountType === "real" ? "real" : data?.account?.activeMode ?? "practice";
  return (
    <header className="sticky top-0 z-50 flex items-center justify-between px-5 pb-2 pt-[calc(var(--safe-top)+12px)] lg:hidden">
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#05060a] via-[#05060a]/85 to-transparent backdrop-blur-[3px]" />
      <Link href="/app" className="flex items-center gap-2">
        <LogoMark size={30} />
        <Wordmark className="text-[15.5px]" />
      </Link>
      <div className="flex items-center gap-2">
        <Link href="/app/profile" aria-label="Account mode">
          <ModeBadge mode={activeMode} size="sm" />
        </Link>
        <button
          onClick={onOpenNotifications}
          aria-label="Notifications"
          className="relative grid size-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.04] text-[#cfd5df]"
        >
          <Bell size={16} strokeWidth={1.8} />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-mint ring-2 ring-[#05060a]" />
          ) : null}
        </button>
        <Link
          href="/app/profile"
          className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-mint/25 to-violet/30 text-[10.5px] font-semibold text-white ring-1 ring-white/10"
        >
          {initials(data?.user.name ?? "S")}
        </Link>
      </div>
    </header>
  );
}

function BottomTabs({ pathname }: { pathname: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 lg:hidden">
      <div className="absolute inset-0 border-t border-white/[0.07] bg-[#080a0f]/85 backdrop-blur-2xl" />
      <div className="relative mx-auto flex max-w-md items-stretch justify-around px-2 pb-[calc(var(--safe-bottom)+6px)] pt-1.5">
        {NAV.map((item) => {
          const isActive = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative flex min-w-[64px] flex-col items-center gap-1 rounded-2xl px-3 py-1.5"
            >
              {isActive ? (
                <motion.span
                  layoutId="tab-active"
                  className="absolute inset-0 rounded-2xl bg-white/[0.06]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <item.icon
                size={20}
                strokeWidth={isActive ? 2.1 : 1.6}
                className={cn("relative transition-colors", isActive ? "text-mint" : "text-[#6f7787]")}
              />
              <span
                className={cn(
                  "relative text-[9.5px] font-medium tracking-wide",
                  isActive ? "text-white" : "text-[#6f7787]"
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function NotificationSheet({
  open,
  onClose,
  onRead,
}: {
  open: boolean;
  onClose: () => void;
  onRead: () => void;
}) {
  const { data } = useAppData();
  const notifications = data?.notifications ?? [];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Notifications"
      description="Only the moments that matter."
      footer={
        notifications.length ? (
          <button
            onClick={onRead}
            className="w-full rounded-2xl border border-white/[0.07] bg-white/[0.03] py-3 text-[13px] font-medium text-muted transition-colors hover:text-white"
          >
            Mark all as read
          </button>
        ) : null
      }
    >
      <div className="max-h-[58vh] space-y-2 overflow-y-auto no-scrollbar">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-white/[0.04] text-faint">
              <Bell size={20} />
            </span>
            <p className="text-sm text-white">All quiet for now</p>
            <p className="mt-1 max-w-[240px] text-[12px] leading-relaxed text-muted">
              We&apos;ll tap you on the shoulder when a bot wins, needs a nudge, or trips Risk Guard.
            </p>
          </div>
        ) : (
          notifications.map((notification) => {
            const tone = NOTIFICATION_TONES[notification.kind] ?? NOTIFICATION_TONES.started;
            const Icon = tone.icon;
            return (
              <div
                key={notification.id}
                className={cn(
                  "relative flex gap-3 rounded-2xl border p-3.5",
                  notification.read
                    ? "border-white/[0.05] bg-white/[0.02]"
                    : "border-white/[0.09] bg-white/[0.045]"
                )}
              >
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-xl"
                  style={{ background: tone.bg, color: tone.color }}
                >
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="pr-4 text-[12.5px] font-medium leading-snug text-white">
                    {notification.title}
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{notification.body}</p>
                  <p className="mt-1.5 text-[10px] text-faint">{timeAgo(notification.created_at)}</p>
                </div>
                {!notification.read ? (
                  <span className="absolute right-3 top-3 size-1.5 rounded-full bg-mint" />
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </Sheet>
  );
}
