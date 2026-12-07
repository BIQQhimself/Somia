"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CURRENCY_OPTIONS,
  FALLBACK_RATES,
  convertCurrency,
  currencyForLocale,
  type FxSnapshot,
} from "@/lib/fx";

const CURRENCY_KEY = "somnia.display-currency";
const ENABLED_KEY = "somnia.local-currency-enabled";
const FX_CACHE_KEY = "somnia.fx.usd";
const CACHE_MS = 1000 * 60 * 60 * 6;

type FxSource = FxSnapshot["source"] | "cache";

export function useLocalCurrency() {
  const [currency, setCurrencyState] = useState("USD");
  const [enabled, setEnabledState] = useState(true);
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_RATES);
  const [source, setSource] = useState<FxSource>("fallback");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;

    const stored = window.localStorage.getItem(CURRENCY_KEY);
    const detected =
      stored && /^[A-Z]{3}$/.test(stored)
        ? stored
        : currencyForLocale(
            navigator.languages?.[0] || navigator.language,
            Intl.DateTimeFormat().resolvedOptions().timeZone
          );
    setCurrencyState(detected);
    setEnabledState(window.localStorage.getItem(ENABLED_KEY) !== "false");

    try {
      const raw = window.localStorage.getItem(FX_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as {
          rates?: Record<string, number>;
          updatedAt?: number;
          cachedAt?: number;
        };
        if (cached.rates && cached.cachedAt && Date.now() - cached.cachedAt < CACHE_MS) {
          setRates({ ...FALLBACK_RATES, ...cached.rates });
          setSource("cache");
          setUpdatedAt(cached.updatedAt ?? cached.cachedAt);
        }
      }
    } catch {
      /* storage can be unavailable */
    }

    fetch("/api/fx", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("fx_failed"))))
      .then((snapshot: FxSnapshot) => {
        if (!alive || !snapshot.rates) return;
        setRates({ ...FALLBACK_RATES, ...snapshot.rates });
        setSource(snapshot.source);
        setUpdatedAt(snapshot.updatedAt);
        try {
          window.localStorage.setItem(
            FX_CACHE_KEY,
            JSON.stringify({ rates: snapshot.rates, updatedAt: snapshot.updatedAt, cachedAt: Date.now() })
          );
        } catch {
          /* ignore quota */
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setReady(true);
      });

    return () => {
      alive = false;
    };
  }, []);

  const setCurrency = useCallback((next: string) => {
    const normalized = next.toUpperCase();
    setCurrencyState(normalized);
    try {
      window.localStorage.setItem(CURRENCY_KEY, normalized);
    } catch {
      /* ignore quota */
    }
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      window.localStorage.setItem(ENABLED_KEY, String(next));
    } catch {
      /* ignore quota */
    }
  }, []);

  const toggleEnabled = useCallback(() => {
    setEnabledState((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(ENABLED_KEY, String(next));
      } catch {
        /* ignore quota */
      }
      return next;
    });
  }, []);

  const convert = useCallback(
    (amount: number, from: string) => {
      const value = convertCurrency(amount, from, currency, rates);
      return Number.isFinite(value) ? value : null;
    },
    [currency, rates]
  );

  return {
    currency,
    setCurrency,
    enabled,
    setEnabled,
    toggleEnabled,
    convert,
    rates,
    source,
    updatedAt,
    ready,
    options: CURRENCY_OPTIONS,
  };
}
