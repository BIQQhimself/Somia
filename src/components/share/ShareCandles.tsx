"use client";

import { useEffect, useRef } from "react";
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { ShareChart } from "@/lib/share-chart";

function rgba(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function ShareCandles({
  chart,
  accent,
  win,
  height = 330,
}: {
  chart: ShareChart;
  accent: string;
  win: boolean;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const instance = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#6b6e64",
        fontSize: 10,
        fontFamily: "var(--font-plex), monospace",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.025)" },
        horzLines: { color: "rgba(255,255,255,0.045)" },
      },
      rightPriceScale: {
        borderVisible: false,
        entireTextOnly: true,
        scaleMargins: { top: 0.16, bottom: 0.12 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: true,
        rightOffset: 1,
        fixLeftEdge: true,
        lockVisibleTimeRangeOnResize: true,
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: {
          color: "rgba(255,255,255,0.16)",
          width: 1,
          style: 3,
          labelBackgroundColor: "#161923",
        },
        horzLine: {
          color: rgba(accent, 0.35),
          width: 1,
          style: 3,
          labelBackgroundColor: "#161923",
        },
      },
      handleScale: false,
      handleScroll: false,
      watermark: {
        visible: true,
        text: "SOMNIA",
        color: "rgba(255,255,255,0.025)",
        fontSize: 58,
        horzAlign: "center",
        vertAlign: "center",
      },
      localization: {
        priceFormatter: (value: number) => value.toFixed(chart.decimals),
      },
    });
    chartRef.current = instance;

    const series = instance.addCandlestickSeries({
      upColor: "#d7f36a",
      downColor: "#ff7189",
      borderVisible: false,
      wickUpColor: "rgba(215,243,106,0.62)",
      wickDownColor: "rgba(255,113,137,0.6)",
      priceLineVisible: false,
      lastValueVisible: false,
      priceFormat: {
        type: "price",
        precision: chart.decimals,
        minMove: 10 ** -chart.decimals,
      },
    });
    seriesRef.current = series;
    series.setData(
      chart.candles.map((candle) => ({
        time: candle.time as UTCTimestamp,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      }))
    );

    const entry = chart.candles[chart.entryIndex];
    const exit = chart.candles[chart.exitIndex];
    if (entry) {
      series.createPriceLine({
        price: entry.close,
        color: "rgba(255,255,255,0.35)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Entry",
      });
    }
    if (exit) {
      series.createPriceLine({
        price: exit.close,
        color: win ? "rgba(215,243,106,0.6)" : "rgba(255,113,137,0.6)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Exit",
      });
    }

    series.setMarkers([
      ...(entry
        ? [
            {
              time: entry.time as UTCTimestamp,
              position: "belowBar" as const,
              color: "#d7f36a",
              shape: "arrowUp" as const,
              text: "ENTRY",
              size: 1.4,
            },
          ]
        : []),
      ...(exit
        ? [
            {
              time: exit.time as UTCTimestamp,
              position: "aboveBar" as const,
              color: win ? "#d7f36a" : "#ff7189",
              shape: "arrowDown" as const,
              text: win ? "EXIT · WIN" : "EXIT · LOSS",
              size: 1.4,
            },
          ]
        : []),
    ]);

    instance.timeScale().fitContent();

    const resize = new ResizeObserver(() => {
      instance.applyOptions({ width: container.clientWidth });
    });
    resize.observe(container);

    return () => {
      resize.disconnect();
      instance.remove();
      seriesRef.current = null;
      chartRef.current = null;
    };
  }, [accent, chart, height, win]);

  return <div ref={containerRef} className="w-full" style={{ height }} />;
}
