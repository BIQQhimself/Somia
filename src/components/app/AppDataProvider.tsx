"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { DashboardData } from "@/lib/types";
import { useToast } from "@/components/ui/Toast";
import type { RiskTier } from "@/lib/bots";

type ApiError = Error & { code?: string };

type AppDataContextValue = {
  data: DashboardData | null;
  refreshing: boolean;
  refresh: () => Promise<DashboardData | null>;
  startBot: (slug: string, riskTier: RiskTier, accountId?: string | null, confirmReal?: boolean) => Promise<void>;
  stopBot: (slug: string) => Promise<void>;
  markNotificationsRead: () => Promise<void>;
  disconnectDeriv: () => Promise<void>;
  busy: string | null;
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  let payload: Record<string, unknown> = {};
  try {
    payload = await response.json();
  } catch {
    /* no body */
  }
  if (!response.ok) {
    const error = new Error(
      (payload.message as string) || (payload.error as string) || "Something went wrong."
    ) as ApiError;
    error.code = payload.error as string;
    throw error;
  }
  return payload as T;
}

export function AppDataProvider({
  initialData,
  children,
}: {
  initialData: DashboardData;
  children: ReactNode;
}) {
  const [data, setData] = useState<DashboardData | null>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const inFlight = useRef(false);
  const lastToastId = useRef<string | null>(initialData.notifications[0]?.id ?? null);
  const mountedAt = useRef(Date.now());
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (inFlight.current || (typeof document !== "undefined" && document.hidden)) {
      return data;
    }
    inFlight.current = true;
    setRefreshing(true);
    try {
      const next = await request<DashboardData>("/api/dashboard", { cache: "no-store" });
      setData(next);
      const latest = next.notifications[0];
      if (latest && latest.id !== lastToastId.current) {
        const isNew = new Date(latest.created_at).getTime() > mountedAt.current;
        if (isNew && !latest.read) {
          toast.push({ kind: latest.kind === "risk" ? "info" : "success", title: latest.title, body: latest.body });
        }
        lastToastId.current = latest.id;
      }
      return next;
    } catch {
      return data;
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [data, toast]);

  useEffect(() => {
    const interval = setInterval(() => refresh(), 7000);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refresh]);

  const startBot = useCallback(
    async (slug: string, riskTier: RiskTier, accountId?: string | null, confirmReal?: boolean) => {
      setBusy(`start:${slug}`);
      try {
        await request(`/api/bots/${slug}/start`, {
          method: "POST",
          body: JSON.stringify({ riskTier, accountId: accountId ?? undefined, confirmReal }),
        });
        await refresh();
        toast.success("Your bot is on watch", "You can close the app — it keeps working.");
      } finally {
        setBusy(null);
      }
    },
    [refresh, toast]
  );

  const stopBot = useCallback(
    async (slug: string) => {
      setBusy(`stop:${slug}`);
      try {
        await request(`/api/bots/${slug}/stop`, { method: "POST", body: "{}" });
        await refresh();
        toast.success("Bot stopped", "No new orders will be placed.");
      } finally {
        setBusy(null);
      }
    },
    [refresh, toast]
  );

  const markNotificationsRead = useCallback(async () => {
    setData((current) =>
      current
        ? {
            ...current,
            unread: 0,
            notifications: current.notifications.map((notification) => ({ ...notification, read: true })),
          }
        : current
    );
    await request("/api/notifications/read", { method: "POST", body: "{}" }).catch(() => undefined);
  }, []);

  const disconnectDeriv = useCallback(async () => {
    await request("/api/deriv/disconnect", { method: "POST", body: "{}" });
    await refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({
      data,
      refreshing,
      refresh,
      startBot,
      stopBot,
      markNotificationsRead,
      disconnectDeriv,
      busy,
    }),
    [data, refreshing, refresh, startBot, stopBot, markNotificationsRead, disconnectDeriv, busy]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error("useAppData must be used inside AppDataProvider");
  return context;
}
