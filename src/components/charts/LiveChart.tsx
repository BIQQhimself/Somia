"use client";

import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
} from "lightweight-charts";
import { ArrowDownRight, ArrowUpRight, Radio } from "lucide-react";
import { cn } from "@/lib/utils";

type Tick = { epoch: number; quote: number; digit: number };

function rgba(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function LiveChart({
  symbol,
  accent,
  decimals = 2,
  height = 260,
  className,
}: {
  symbol: string;
  accent: string;
  decimals?: number;
  height?: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const lastTimeRef = useRef(0);
  const firstPriceRef = useRef<number | null>(null);

  const [price, setPrice] = useState<number | null>(null);
  const [change, setChange] = useState(0);
  const [source, setSource] = useState<"simulated" | "deriv">("simulated");
  const [range, setRange] = useState<{ high: number; low: number } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#5f6778",
        fontSize: 10,
        fontFamily: "var(--font-inter), Inter, sans-serif",
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: "rgba(255,255,255,0.035)" },
      },
      rightPriceScale: {
        borderVisible: false,
        entireTextOnly: true,
        scaleMargins: { top: 0.18, bottom: 0.16 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 3,
        barSpacing: 2.4,
        fixLeftEdge: true,
        lockVisibleTimeRangeOnResize: true,
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: {
          color: "rgba(255,255,255,0.16)",
          width: 1,
          style: 3,
          labelBackgroundColor: "#1a2130",
        },
        horzLine: {
          color: rgba(accent, 0.35),
          width: 1,
          style: 3,
          labelBackgroundColor: "#1a2130",
        },
      },
      handleScale: false,
      handleScroll: false,
      localization: { priceFormatter: (value: number) => value.toFixed(decimals) },
    });
    chartRef.current = chart;

    const series = chart.addAreaSeries({
      lineColor: accent,
      topColor: rgba(accent, 0.26),
      bottomColor: rgba(accent, 0.01),
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerBorderColor: "#05060a",
      crosshairMarkerBackgroundColor: accent,
      crosshairMarkerRadius: 4,
    });
    seriesRef.current = series;

    const resize = new ResizeObserver(() => {
      chart.applyOptions({ width: container.clientWidth });
    });
    resize.observe(container);

    const stream = new EventSource(`/api/market/stream?symbol=${encodeURIComponent(symbol)}`);

    const accept = (tick: Tick, initial: boolean) => {
      if (!Number.isFinite(tick.quote)) return;
      if (initial) {
        series.update({ time: tick.epoch as never, value: tick.quote });
        lastTimeRef.current = tick.epoch;
        return;
      }
      if (tick.epoch <= lastTimeRef.current) return;
      series.update({ time: tick.epoch as never, value: tick.quote });
      lastTimeRef.current = tick.epoch;
    };

    stream.addEventListener("snapshot", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        source: "simulated" | "deriv";
        ticks: Tick[];
      };
      if (!payload.ticks?.length) return;
      const data = payload.ticks
        .filter((tick) => Number.isFinite(tick.quote))
        .map((tick) => ({ time: tick.epoch as never, value: tick.quote }));
      const deduped = data.filter((tick, index) => index === 0 || tick.time !== data[index - 1].time);
      series.setData(deduped);
      const last = payload.ticks[payload.ticks.length - 1];
      lastTimeRef.current = last.epoch;
      firstPriceRef.current = payload.ticks[0].quote;
      setPrice(last.quote);
      setSource(payload.source);
      const quotes = payload.ticks.map((tick) => tick.quote);
      setRange({ high: Math.max(...quotes), low: Math.min(...quotes) });
      setChange(((last.quote - payload.ticks[0].quote) / payload.ticks[0].quote) * 100);
    });

    stream.addEventListener("tick", (event) => {
      const tick = JSON.parse((event as MessageEvent).data) as Tick;
      accept(tick, false);
      setPrice(tick.quote);
      if (firstPriceRef.current) {
        setChange(((tick.quote - firstPriceRef.current) / firstPriceRef.current) * 100);
      }
      setRange((current) =>
        current
          ? { high: Math.max(current.high, tick.quote), low: Math.min(current.low, tick.quote) }
          : { high: tick.quote, low: tick.quote }
      );
    });

    stream.addEventListener("status", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { source: "simulated" | "deriv" };
      setSource(payload.source);
    });

    return () => {
      stream.close();
      resize.disconnect();
      chart.remove();
      seriesRef.current = null;
      chartRef.current = null;
    };
  }, [symbol, accent, decimals, height]);

  const positive = change >= 0;

  return (
    <div className={cn("relative", className)}>
      <div className="flex items-start justify-between gap-3 px-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              <Radio size={11} className={source === "deriv" ? "text-mint" : "text-violet"} />
              {symbol}
            </span>
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[8.5px] font-medium uppercase tracking-[0.1em] text-faint">
              {source === "deriv" ? "deriv live" : "sim feed"}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="num text-[30px] font-semibold leading-none tracking-[-0.04em] text-white sm:text-[34px]">
              {price === null ? "—" : price.toFixed(decimals)}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                positive ? "bg-mint/10 text-mint" : "bg-rose/10 text-rose"
              )}
            >
              {positive ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
              {positive ? "+" : ""}
              {change.toFixed(2)}%
            </span>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[9px] uppercase tracking-[0.14em] text-faint">session</p>
          <p className="num mt-1 text-[11px] text-white/70">
            H {range ? range.high.toFixed(decimals) : "—"}
          </p>
          <p className="num text-[11px] text-white/70">
            L {range ? range.low.toFixed(decimals) : "—"}
          </p>
        </div>
      </div>

      <div ref={containerRef} className="mt-3 w-full" style={{ height }} />
    </div>
  );
}
