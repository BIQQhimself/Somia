import { ImageResponse } from "next/og";
import { getSharedTrade } from "@/lib/share";
import { money } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Somnia trade result";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function price(value: number, decimals: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function CandlePreview({
  candles,
  entryIndex,
  exitIndex,
}: {
  candles: { open: number; high: number; low: number; close: number }[];
  entryIndex: number;
  exitIndex: number;
}) {
  const sample = candles.filter((_, index) => index % 2 === 0);
  const highs = sample.map((candle) => candle.high);
  const lows = sample.map((candle) => candle.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const range = Math.max(max - min, 0.000001);
  const height = 178;

  return (
    <div style={{ display: "flex", position: "relative", width: 520, height }}>
      {sample.map((candle, index) => {
        const up = candle.close >= candle.open;
        const top = ((max - Math.max(candle.open, candle.close)) / range) * height;
        const bottom = ((max - Math.min(candle.open, candle.close)) / range) * height;
        const bodyHeight = Math.max(3, bottom - top);
        const wickTop = ((max - candle.high) / range) * height;
        const wickBottom = ((max - candle.low) / range) * height;
        return (
          <div
            key={index}
            style={{
              position: "relative",
              width: 14,
              height,
              display: "flex",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 6,
                top: wickTop,
                width: 2,
                height: Math.max(2, wickBottom - wickTop),
                background: up ? "rgba(215,243,106,0.58)" : "rgba(255,113,137,0.55)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 2,
                top,
                width: 10,
                height: bodyHeight,
                borderRadius: 2,
                background: up ? "#d7f36a" : "#ff7189",
              }}
            />
          </div>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: `${(entryIndex / Math.max(1, candles.length - 1)) * 100}%`,
          top: 0,
          bottom: 0,
          borderLeft: "1px dashed rgba(215,243,106,0.65)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: `${(exitIndex / Math.max(1, candles.length - 1)) * 100}%`,
          top: 0,
          bottom: 0,
          borderLeft: "1px dashed rgba(255,255,255,0.45)",
        }}
      />
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trade = getSharedTrade(token);

  if (!trade) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            background: "linear-gradient(145deg, #06070b, #0b0d14)",
            color: "white",
            fontFamily: "sans-serif",
          }}
        >
          <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: -3 }}>somnia</div>
          <div style={{ marginTop: 14, fontSize: 26, color: "#9a9d92" }}>Your money works the night shift.</div>
        </div>
      ),
      size
    );
  }

  const win = trade.outcome === "win";
  const accent = win ? "#d7f36a" : "#ff7189";
  const decimals = trade.chart.decimals;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 54,
          background: `radial-gradient(900px 460px at 82% 0%, ${accent}24, transparent 68%), linear-gradient(145deg, #06070b 0%, #0a0c13 58%, #080a10 100%)`,
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 46,
                height: 46,
                borderRadius: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "linear-gradient(160deg, #f4ffc9, #d7f36a 55%, #b4dc3d)",
                color: "#11150a",
                fontSize: 26,
                fontWeight: 800,
              }}
            >
              S
            </div>
            <div style={{ display: "flex", fontSize: 31, fontWeight: 700, letterSpacing: -1.4 }}>somnia</div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              border: "1px solid rgba(255,255,255,0.14)",
              borderRadius: 999,
              padding: "9px 16px",
              fontSize: 14,
              letterSpacing: 1.5,
              color: "#b9bcb1",
            }}
          >
            <div style={{ width: 7, height: 7, borderRadius: 999, background: accent }} />
            {trade.sourceLabel.toUpperCase()} RESULT
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", gap: 44, alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 540 }}>
            <div style={{ display: "flex", fontSize: 15, letterSpacing: 2.6, color: "#8e9187" }}>
              {trade.botName.toUpperCase()} · {trade.marketLabel.toUpperCase()}
            </div>
            <div
              style={{
                display: "flex",
                marginTop: 8,
                fontSize: 104,
                lineHeight: 0.98,
                fontWeight: 700,
                letterSpacing: -6,
                color: accent,
              }}
            >
              {money(trade.pnl, "USD", true)}
            </div>
            <div style={{ display: "flex", marginTop: 10, fontSize: 24, color: "#d8dacf" }}>
              {trade.contractLabel} · {trade.durationSec}s contract
            </div>
            <div style={{ display: "flex", gap: 12, marginTop: 28 }}>
              {[
                ["ENTRY", price(trade.entryPrice, decimals)],
                ["EXIT", price(trade.exitPrice, decimals)],
                ["STAKE", money(trade.stake)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    border: "1px solid rgba(255,255,255,0.11)",
                    borderRadius: 16,
                    padding: "12px 16px",
                    minWidth: 142,
                    background: "rgba(255,255,255,0.035)",
                  }}
                >
                  <div style={{ fontSize: 11, letterSpacing: 1.8, color: "#777b70" }}>{label}</div>
                  <div style={{ marginTop: 5, fontSize: 22, fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
              <div style={{ fontSize: 13, letterSpacing: 2, color: "#8e9187" }}>CANDLE REPLAY</div>
              <div style={{ fontSize: 13, color: "#8e9187" }}>{trade.symbol}</div>
            </div>
            <div
              style={{
                display: "flex",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 24,
                padding: "22px 18px",
                background: "rgba(255,255,255,0.025)",
              }}
            >
              <CandlePreview
                candles={trade.chart.candles}
                entryIndex={trade.chart.entryIndex}
                exitIndex={trade.chart.exitIndex}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: 14, color: "#8e9187" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ width: 6, height: 6, borderRadius: 999, background: "#d7f36a" }} />
                Entry {price(trade.entryPrice, decimals)}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ width: 6, height: 6, borderRadius: 999, background: accent }} />
                Exit {price(trade.exitPrice, decimals)}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 19, color: "#a6a99f" }}>
            See the candle replay. Start your own night shift.
          </div>
          <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: "#d7f36a" }}>somnia.app →</div>
        </div>
      </div>
    ),
    size
  );
}
