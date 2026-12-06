import "server-only";
import { MARKET_CATALOG } from "./engine-v2/markets";
const DERIV_PUBLIC_WS_URL = "wss://api.derivws.com/trading/v1/options/ws/public";

export type Tick = { epoch: number; quote: number; digit: number };
export type FeedSource = "simulated" | "deriv";

type SymbolConfig = {
  base: number;
  decimals: number;
  vol: number;
  drift?: number;
  spike?: boolean;
  meanReversion?: number;
};

const SYMBOLS: Record<string, SymbolConfig> = Object.fromEntries(
  MARKET_CATALOG.map((market) => [
    market.symbol,
    {
      base: market.base,
      decimals: market.decimals,
      vol: market.volatility,
      drift: market.symbol.startsWith("BOOM") ? -0.000005 : market.symbol.startsWith("CRASH") ? 0.000005 : 0,
      spike: market.symbol.startsWith("BOOM") || market.symbol.startsWith("CRASH"),
      meanReversion: market.symbol === "R_10" ? 0.4 : 0,
    },
  ])
);

export const SUPPORTED_SYMBOLS = Object.keys(SYMBOLS);

const HISTORY = 10000;
const TICK_MS = 1000;

function gaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function digitOf(quote: number, decimals: number) {
  const fixed = Math.abs(quote).toFixed(decimals);
  return Number(fixed.slice(-1));
}

type SymbolState = { price: number; momentum: number; sinceSpike: number };

class MarketFeed {
  source: FeedSource = "simulated";
  private symbols = new Set<string>();
  private buffers = new Map<string, Tick[]>();
  private state = new Map<string, SymbolState>();
  private listeners = new Map<string, Set<(tick: Tick) => void>>();
  private simTimer: NodeJS.Timeout | null = null;
  private derivWs: WebSocket | null = null;
  private derivConnecting = false;
  private lastDerivAttempt = 0;
  private retryTimer: NodeJS.Timeout | null = null;

  ensureSymbols(symbols: string[]) {
    let added = false;
    for (const symbol of symbols) {
      if (!SYMBOLS[symbol] || this.symbols.has(symbol)) continue;
      this.symbols.add(symbol);
      this.seed(symbol);
      added = true;
    }
    if (!added && this.simTimer) return;
    this.startSimulator();
    this.connectDeriv();
  }

  private tickConfig(symbol: string) {
    return SYMBOLS[symbol] ?? SYMBOLS.R_100;
  }

  private seed(symbol: string) {
    const config = this.tickConfig(symbol);
    const now = Math.floor(Date.now() / 1000);
    const ticks: Tick[] = [];
    let price = config.base * (1 + (Math.random() - 0.5) * 0.01);
    let momentum = 0;
    for (let i = HISTORY; i > 0; i--) {
      momentum = momentum * 0.9 + gaussian() * config.vol * 0.32;
      const reversion = -(config.meanReversion ?? 0) * Math.log(price / config.base);
      price = Math.max(price * (1 + momentum + reversion + gaussian() * config.vol * 0.7), config.base * 0.2);
      ticks.push({
        epoch: now - i,
        quote: Number(price.toFixed(config.decimals)),
        digit: digitOf(price, config.decimals),
      });
    }
    this.buffers.set(symbol, ticks);
    this.state.set(symbol, {
      price: ticks[ticks.length - 1].quote,
      momentum,
      sinceSpike: Math.floor(Math.random() * 40),
    });
  }

  private push(symbol: string, tick: Tick) {
    let buffer = this.buffers.get(symbol);
    if (!buffer) {
      buffer = [];
      this.buffers.set(symbol, buffer);
    }
    const last = buffer[buffer.length - 1];
    if (last && tick.epoch === last.epoch) {
      buffer[buffer.length - 1] = tick;
    } else if (!last || tick.epoch > last.epoch) {
      buffer.push(tick);
      if (buffer.length > HISTORY) buffer.splice(0, buffer.length - HISTORY);
    } else {
      return;
    }
    this.listeners.get(symbol)?.forEach((listener) => {
      try {
        listener(tick);
      } catch {
        /* noop */
      }
    });
  }

  private generate(symbol: string) {
    const config = this.tickConfig(symbol);
    let state = this.state.get(symbol);
    if (!state) {
      this.seed(symbol);
      state = this.state.get(symbol)!;
    }

    let shock = 0;
    state.sinceSpike += 1;
    if (config.spike) {
      if (state.sinceSpike > 110 && Math.random() < 0.035) {
        shock = config.vol * (12 + Math.random() * 18);
        state.sinceSpike = 0;
      } else if (Math.random() < 0.012) {
        shock = -config.vol * (1.5 + Math.random() * 2);
      }
    }

    state.momentum = state.momentum * 0.92 + gaussian() * config.vol * 0.3;
    const reversion = -(config.meanReversion ?? 0) * Math.log(state.price / config.base);
    const change = (config.drift ?? 0) + state.momentum + reversion + gaussian() * config.vol * 0.55 + shock;
    state.price = Math.max(state.price * (1 + change), config.base * 0.2);
    state.price = Number(state.price.toFixed(config.decimals));

    const tick: Tick = {
      epoch: Math.floor(Date.now() / 1000),
      quote: state.price,
      digit: digitOf(state.price, config.decimals),
    };
    this.push(symbol, tick);
  }

  private startSimulator() {
    if (this.simTimer) return;
    this.simTimer = setInterval(() => {
      if (this.source === "deriv" && this.derivWs?.readyState === WebSocket.OPEN) return;
      for (const symbol of this.symbols) this.generate(symbol);
    }, TICK_MS);
    (this.simTimer as NodeJS.Timeout & { unref?: () => void }).unref?.();
  }

  private connectDeriv() {
    const now = Date.now();
    if (this.derivConnecting || this.lastDerivAttempt > now - 1000 * 60 * 10) return;
    this.lastDerivAttempt = now;
    this.derivConnecting = true;

    try {
      const ws = new WebSocket(DERIV_PUBLIC_WS_URL);
      this.derivWs = ws;
      const fail = () => {
        this.derivConnecting = false;
        try {
          ws.close();
        } catch {
          /* noop */
        }
        if (this.source === "deriv") this.source = "simulated";
        this.startSimulator();
      };

      const timeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) fail();
      }, 6000);

      ws.addEventListener("open", () => {
        clearTimeout(timeout);
        this.derivConnecting = false;
        for (const symbol of this.symbols) {
          ws.send(JSON.stringify({ ticks_history: symbol, end: "latest", count: 300, style: "ticks", req_id: `h_${symbol}` }));
          ws.send(JSON.stringify({ ticks: symbol, subscribe: 1, req_id: `s_${symbol}` }));
        }
      });

      ws.addEventListener("message", (event) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (message.error) return;
        if (message.msg_type === "history") {
          const history = message.history as { prices?: number[]; times?: number[] } | undefined;
          const echo = message.echo_req as { ticks_history?: string } | undefined;
          const symbol = echo?.ticks_history;
          if (!symbol || !history?.prices || !history?.times) return;
          const config = this.tickConfig(symbol);
          const ticks: Tick[] = history.prices.map((price, index) => ({
            epoch: history.times![index],
            quote: Number(price.toFixed(config.decimals)),
            digit: digitOf(price, config.decimals),
          })).slice(-HISTORY);
          if (ticks.length > 5) {
            this.buffers.set(symbol, ticks);
            const last = ticks[ticks.length - 1];
            this.state.set(symbol, { price: last.quote, momentum: 0, sinceSpike: 0 });
            this.source = "deriv";
          }
        } else if (message.msg_type === "tick") {
          const tick = message.tick as { epoch: number; quote: number; symbol: string } | undefined;
          if (!tick?.symbol) return;
          const config = this.tickConfig(tick.symbol);
          this.source = "deriv";
          this.push(tick.symbol, {
            epoch: tick.epoch,
            quote: Number(tick.quote.toFixed(config.decimals)),
            digit: digitOf(tick.quote, config.decimals),
          });
        }
      });

      ws.addEventListener("close", fail);
      ws.addEventListener("error", fail);
    } catch {
      this.derivConnecting = false;
    }
  }

  subscribe(symbol: string, listener: (tick: Tick) => void) {
    this.ensureSymbols([symbol]);
    let set = this.listeners.get(symbol);
    if (!set) {
      set = new Set();
      this.listeners.set(symbol, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  snapshot(symbol: string, count = HISTORY): Tick[] {
    this.ensureSymbols([symbol]);
    return (this.buffers.get(symbol) ?? []).slice(-count);
  }

  last(symbol: string): Tick | null {
    this.ensureSymbols([symbol]);
    const buffer = this.buffers.get(symbol);
    return buffer?.[buffer.length - 1] ?? null;
  }

  status() {
    return {
      source: this.source,
      symbols: [...this.symbols],
      derivConnected: this.derivWs?.readyState === WebSocket.OPEN && this.source === "deriv",
    };
  }
}

type GlobalFeed = typeof globalThis & { __somniaFeed?: MarketFeed };

export function marketFeed() {
  const globalRef = globalThis as GlobalFeed;
  if (!globalRef.__somniaFeed) globalRef.__somniaFeed = new MarketFeed();
  return globalRef.__somniaFeed;
}
