"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  House,
  Moon,
  ShieldAlert,
  Sparkles,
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
  { href: "/app", label: "Night desk", short: "Home", icon: House, index: "01" },
  { href: "/app/bots", label: "The roster", short: "Bots", icon: Bot, index: "02" },
  { href: "/app/activity", label: "Night log", short: "Log", icon: Activity, index: "03" },
  { href: "/app/profile", label: "Control room", short: "You", icon: UserRound, index: "04" },
];

const NOTIFICATION_TONES: Record<string, { icon: typeof Sparkles; color: string; bg: string }> = {
  risk: { icon: ShieldAlert, color: "#c9c0ff", bg: "rgba(184,168,255,0.14)" },
  badge: { icon: Trophy, color: "#ffc46b", bg: "rgba(255,196,107,0.14)" },
  win: { icon: ArrowUpRight, color: "#d7f36a", bg: "rgba(215,243,106,0.14)" },
  started: { icon: Bot, color: "#9db8ff", bg: "rgba(157,184,255,0.14)" },
  stopped: { icon: Bot, color: "#9a9d92", bg: "rgba(255,255,255,0.06)" },
  streak: { icon: Sparkles, color: "#ffc46b", bg: "rgba(255,196,107,0.14)" },
  welcome: { icon: Sparkles, color: "#d7f36a", bg: "rgba(215,243,106,0.14)" },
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

      {data?.platform.maintenanceMode ? (
        <div className="border-b border-gold/20 bg-gold/[0.07] px-4 py-2.5 text-center text-[11px] leading-relaxed text-gold lg:pl-[276px]">
          <ShieldAlert size={13} className="mr-1.5 inline-block align-[-2px]" />
          {data.platform.maintenanceMessage}
        </div>
      ) : null}

      <DesktopSidebar
        pathname={pathname}
        onOpenNotifications={() => setNotificationsOpen(true)}
        unread={unread}
      />

      <div className="lg:pl-[276px]">
        <MobileHeader onOpenNotifications={() => setNotificationsOpen(true)} unread={unread} />
        <main className="mx-auto w-full max-w-[1240px] px-5 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+38px)] pt-3 lg:px-11 lg:pb-20 lg:pt-12">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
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
  const currency = activeDeriv?.currency ?? data?.account?.currency ?? "USD";

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[276px] flex-col border-r border-white/[0.07] px-6 pb-7 pt-8 lg:flex">
      <Link href="/app" className="flex items-center gap-3 px-1">
        <LogoMark size={38} />
        <div>
          <Wordmark className="block text-[18px]" />
          <span className="mt-0.5 block font-mono text-[8.5px] uppercase tracking-[0.28em] text-faint">
            night desk
          </span>
        </div>
      </Link>

      <div className="mt-6 flex items-center justify-between border-y border-white/[0.07] py-3">
        <AccountModeBadge derivType={activeDeriv?.accountType} fallback={activeMode} />
        <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-faint">
          <span className="live-dot !size-1" />
          {active ? `${active} on watch` : "quiet"}
        </span>
      </div>

      <p className="kicker mb-3 mt-8 px-1">Navigate</p>
      <nav className="space-y-0.5">
        {NAV.map((item) => {
          const isActive = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex h-[52px] items-center gap-3 border-l px-3 text-[13px] font-medium transition-colors",
                isActive
                  ? "border-mint text-white"
                  : "border-transparent text-muted hover:border-white/20 hover:text-white"
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-y-1.5 left-0 right-0 -z-10 bg-[linear-gradient(90deg,rgba(215,243,106,0.08),transparent)]"
                  transition={{ type: "spring", stiffness: 400, damping: 36 }}
                />
              ) : null}
              <span className="index-num w-5 shrink-0">{item.index}</span>
              <item.icon size={16} strokeWidth={isActive ? 2 : 1.7} />
              <span className="flex-1">{item.label}</span>
              <ArrowUpRight
                size={13}
                className={cn(
                  "transition-all duration-300",
                  isActive ? "text-mint opacity-100" : "text-faint opacity-0 group-hover:opacity-100"
                )}
              />
            </Link>
          );
        })}
      </nav>

      <button
        onClick={onOpenNotifications}
        className="group mt-2 flex h-[52px] w-full items-center gap-3 border-l border-transparent px-3 text-[13px] font-medium text-muted transition-colors hover:border-white/20 hover:text-white"
      >
        <span className="index-num w-5 shrink-0">05</span>
        <Bell size={16} strokeWidth={1.7} />
        <span className="flex-1 text-left">Updates</span>
        {unread > 0 ? (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-mint px-1 font-mono text-[9px] font-semibold text-[#12160a]">
            {unread}
          </span>
        ) : null}
      </button>

      <div className="mt-auto space-y-4 pt-8">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="pointer-events-none absolute -right-10 -top-10 size-28 rounded-full bg-mint/[0.12] blur-2xl" />
          <div className="relative flex items-center justify-between">
            <span className="kicker">Tonight</span>
            <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-faint">
              <Moon size={10} /> {active} bots
            </span>
          </div>
          <p className={cn("num relative mt-2.5 text-[26px] font-medium", todayPnl >= 0 ? "text-white" : "text-rose")}>
            {money(todayPnl, currency, true)}
          </p>
          <div className="relative mt-3 h-8">
            <SparkBars />
          </div>
        </div>

        <Link href="/app/bots" className="btn btn-primary h-11 w-full text-[12.5px]">
          <Bot size={15} /> Wake a bot
        </Link>

        <Link
          href="/app/profile"
          className="flex items-center gap-3 border-t border-white/[0.07] pt-4 transition-colors hover:text-white"
        >
          <span className="grid size-9 place-items-center rounded-full border border-white/10 bg-[linear-gradient(145deg,rgba(215,243,106,0.2),rgba(184,168,255,0.18))] text-[10.5px] font-semibold text-white">
            {initials(data?.user.name ?? "S")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-medium text-white">{data?.user.name}</span>
            <span className="flex items-center gap-1.5 truncate font-mono text-[8px] uppercase tracking-[0.06em] text-faint">
              {activeDeriv ? (
                <>
                  <span className={cn("size-1.5 rounded-full", activeDeriv.accountType === "real" ? "bg-gold" : "bg-mint")} />
                  Deriv {activeDeriv.accountType} / {activeDeriv.accountId}
                </>
              ) : (
                <>
                  <span className="size-1.5 rounded-full bg-mint" /> Practice mode
                </>
              )}
            </span>
          </span>
          <ArrowUpRight size={13} className="text-faint" />
        </Link>
      </div>
    </aside>
  );
}

function AccountModeBadge({
  derivType,
  fallback,
}: {
  derivType?: "demo" | "real";
  fallback: "practice" | "real";
}) {
  if (!derivType) return <ModeBadge mode={fallback} size="sm" />;
  const real = derivType === "real";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[8px] font-medium uppercase tracking-[0.1em]",
        real
          ? "border-gold/25 bg-gold/[0.09] text-gold"
          : "border-mint/20 bg-mint/[0.08] text-mint"
      )}
    >
      <span className={cn("size-1.5 rounded-full", real ? "bg-gold" : "bg-mint")} />
      {real ? "Real" : "Deriv demo"}
    </span>
  );
}

function SparkBars() {
  const heights = [26, 40, 22, 58, 34, 72, 46];
  return (
    <div className="flex h-full items-end gap-1.5">
      {heights.map((height, index) => (
        <span
          key={index}
          className="flex-1 rounded-[2px]"
          style={{
            height: `${height}%`,
            background:
              index === heights.length - 1
                ? "linear-gradient(180deg,#f4ffc9,#b4dc3d)"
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
    <header className="sticky top-0 z-50 lg:hidden">
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#06070b] via-[#06070b]/88 to-transparent backdrop-blur-[8px]" />
      <div className="flex items-center justify-between px-5 pb-2 pt-[calc(var(--safe-top)+14px)]">
        <Link href="/app" className="flex items-center gap-2.5">
          <LogoMark size={32} />
          <span>
            <Wordmark className="block text-[16px]" />
            <span className="block font-mono text-[7.5px] uppercase tracking-[0.26em] text-faint">
              night desk
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/app/profile" aria-label="Account mode">
            <AccountModeBadge derivType={activeDeriv?.accountType} fallback={activeMode} />
          </Link>
          <button
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="relative grid size-9 place-items-center rounded-full border border-white/[0.09] bg-white/[0.035] text-[#d7d8ce]"
          >
            <Bell size={16} strokeWidth={1.8} />
            {unread > 0 ? (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-mint ring-2 ring-[#06070b]" />
            ) : null}
          </button>
          <Link
            href="/app/profile"
            className="grid size-9 place-items-center rounded-full border border-white/10 bg-[linear-gradient(145deg,rgba(215,243,106,0.2),rgba(184,168,255,0.18))] text-[10px] font-semibold text-white"
          >
            {initials(data?.user.name ?? "S")}
          </Link>
        </div>
      </div>
      <div className="mx-5 h-px bg-gradient-to-r from-white/[0.12] via-white/[0.04] to-transparent" />
    </header>
  );
}

function BottomTabs({ pathname }: { pathname: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[calc(var(--safe-bottom)+8px)] lg:hidden">
      <div className="dock mx-auto flex max-w-md items-stretch justify-around rounded-[24px] px-1.5 py-1.5">
        {NAV.map((item) => {
          const isActive = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative flex min-w-[62px] flex-col items-center gap-1 rounded-[18px] px-2.5 py-2"
            >
              {isActive ? (
                <motion.span
                  layoutId="tab-active"
                  className="absolute inset-0 rounded-[18px] bg-white/[0.06] ring-1 ring-white/[0.06]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <item.icon
                size={19}
                strokeWidth={isActive ? 2.1 : 1.6}
                className={cn("relative transition-colors", isActive ? "text-mint" : "text-[#777a70]")}
              />
              <span
                className={cn(
                  "relative font-mono text-[8.5px] font-medium uppercase tracking-[0.1em]",
                  isActive ? "text-white" : "text-[#777a70]"
                )}
              >
                {item.short}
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
      title="Night log"
      description="Only the moments that matter."
      footer={
        notifications.length ? (
          <button
            onClick={onRead}
            className="w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-white"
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
                    ? "border-white/[0.05] bg-white/[0.015]"
                    : "border-white/[0.1] bg-white/[0.045]"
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
                  <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
                    {timeAgo(notification.created_at)}
                  </p>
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
