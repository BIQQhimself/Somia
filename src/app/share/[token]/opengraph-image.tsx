import { ImageResponse } from "next/og";
import { requestPublicOrigin } from "@/lib/public-origin";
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

type Candle = {
  open: number;
  high: number;
  low: number;
  close: number;
};

function CandleChart({
  candles,
  entryIndex,
  exitIndex,
  decimals,
  accent,
}: {
  candles: Candle[];
  entryIndex: number;
  exitIndex: number;
  decimals: number;
  accent: string;
}) {
  const width = 520;
  const height = 292;
  const padX = 18;
  const padTop = 22;
  const padBottom = 20;
  const plotW = width - padX * 2 - 42;
  const plotH = height - padTop - padBottom;
  const max = Math.max(...candles.map((candle) => candle.high));
  const min = Math.min(...candles.map((candle) => candle.low));
  const range = Math.max(max - min, 0.000001);
  const y = (value: number) => padTop + ((max - value) / range) * plotH;
  const slot = plotW / candles.length;
  const bodyW = Math.max(3.5, Math.min(7, slot * 0.58));
  const entryX = padX + (entryIndex + 0.5) * slot;
  const exitX = padX + (exitIndex + 0.5) * slot;
  const grid = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      {grid.map((step) => (
        <div
          key={`line-${step}`}
          style={{
            position: "absolute",
            left: padX,
            top: padTop + plotH * step,
            width: plotW,
            height: 1,
            background: step === 0.5 ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.045)",
          }}
        />
      ))}
      {grid.map((step) => (
        <div
          key={`label-${step}`}
          style={{
            position: "absolute",
            left: width - 42,
            top: padTop + plotH * step - 6,
            width: 40,
            fontSize: 9,
            textAlign: "right",
            color: "rgba(255,255,255,0.32)",
          }}
        >
          {price(max - range * step, decimals)}
        </div>
      ))}

      {candles.map((candle, index) => {
        const up = candle.close >= candle.open;
        const bodyTop = y(Math.max(candle.open, candle.close));
        const bodyBottom = y(Math.min(candle.open, candle.close));
        const left = padX + index * slot + (slot - bodyW) / 2;
        return (
          <div key={index} style={{ display: "flex" }}>
            <div
              style={{
                position: "absolute",
                left: left + bodyW / 2 - 0.5,
                top: y(candle.high),
                width: 1,
                height: Math.max(1, y(candle.low) - y(candle.high)),
                background: up ? "rgba(125,247,168,0.44)" : "rgba(255,113,137,0.4)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left,
                top: bodyTop,
                width: bodyW,
                height: Math.max(2, bodyBottom - bodyTop),
                borderRadius: 1,
                background: up ? "#7df7a8" : "#ff7189",
              }}
            />
          </div>
        );
      })}

      <div
        style={{
          position: "absolute",
          left: entryX,
          top: padTop,
          height: plotH,
          borderLeft: "1px dashed rgba(255,255,255,0.38)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: exitX,
          top: padTop,
          height: plotH,
          borderLeft: `1px dashed ${accent}`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: entryX - 18,
          top: padTop - 17,
          fontSize: 9,
          letterSpacing: 1.2,
          color: "rgba(255,255,255,0.55)",
        }}
      >
        ENTRY
      </div>
      <div
        style={{
          position: "absolute",
          left: exitX - 10,
          top: padTop - 17,
          fontSize: 9,
          letterSpacing: 1.2,
          color: accent,
        }}
      >
        EXIT
      </div>
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const origin = await requestPublicOrigin();
  const trade = await getSharedTrade(token, origin);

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
  const accent = win ? "#5dff9a" : "#ff7189";
  const decimals = trade.chart.decimals;
  const duration = trade.durationSec < 60 ? `${trade.durationSec}s` : `${Math.round(trade.durationSec / 60)}m`;
  const returnLabel = `${trade.returnPct >= 0 ? "+" : ""}${trade.returnPct.toFixed(1)}%`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "34px 44px",
          background: `radial-gradient(760px 420px at 84% 4%, ${accent}20, transparent 68%), radial-gradient(520px 340px at 6% 88%, rgba(184,168,255,0.08), transparent 70%), linear-gradient(145deg, #050706 0%, #080c09 58%, #060806 100%)`,
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "linear-gradient(160deg, #eaffc2, #d7f36a 55%, #a9d532)",
                color: "#10140b",
                fontSize: 25,
                fontWeight: 800,
              }}
            >
              S
            </div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: -1.4 }}>somnia</div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              border: "1px solid rgba(255,255,255,0.13)",
              borderRadius: 999,
              padding: "8px 15px",
              fontSize: 12,
              letterSpacing: 1.5,
              color: "#b9bcb1",
            }}
          >
            <div style={{ width: 7, height: 7, borderRadius: 999, background: accent }} />
            VERIFIED OPTIONS RESULT
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 30 }}>
          <div style={{ display: "flex", flexDirection: "column", width: 470 }}>
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                alignItems: "center",
                gap: 8,
                border: `1px solid ${accent}40`,
                background: `${accent}12`,
                borderRadius: 999,
                padding: "7px 13px",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 1.7,
                color: accent,
              }}
            >
              <div style={{ width: 6, height: 6, borderRadius: 999, background: accent }} />
              {trade.contractLabel.toUpperCase()} · {trade.sourceLabel.toUpperCase()}
            </div>

            <div style={{ display: "flex", marginTop: 17, fontSize: 16, color: "#8e9187" }}>
              {trade.botName} · {trade.marketLabel}
            </div>
            <div
              style={{
                display: "flex",
                marginTop: 2,
                fontSize: 112,
                lineHeight: 0.92,
                fontWeight: 800,
                letterSpacing: -6.5,
                color: accent,
              }}
            >
              {money(trade.pnl, "USD", true)}
            </div>
            <div style={{ display: "flex", marginTop: 8, fontSize: 20, color: "#d8dacf" }}>
              {win ? "Profit on a" : "Result on a"} {trade.contractLabel.toLowerCase()} contract · {duration}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              {[
                ["STAKE", money(trade.stake)],
                ["RETURN", returnLabel],
                ["PAYOUT", trade.expectedPayout ? `${trade.expectedPayout.toFixed(2)}×` : "—"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 15,
                    padding: "10px 13px",
                    minWidth: 126,
                    background: "rgba(255,255,255,0.035)",
                  }}
                >
                  <div style={{ fontSize: 9, letterSpacing: 1.6, color: "#777b70" }}>{label}</div>
                  <div style={{ marginTop: 4, fontSize: 20, fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 19, fontSize: 12, color: "#8e9187" }}>
              <div style={{ width: 6, height: 6, borderRadius: 999, background: "#d7f36a" }} />
              Entry {price(trade.entryPrice, decimals)}
              <div style={{ width: 18, height: 1, background: "rgba(255,255,255,0.2)" }} />
              Exit {price(trade.exitPrice, decimals)}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", width: 552 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 10, letterSpacing: 2, color: "#8e9187" }}>PRICE ACTION</div>
                <div style={{ display: "flex", marginTop: 2, fontSize: 17, fontWeight: 700 }}>{trade.marketLabel}</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div
                  style={{
                    display: "flex",
                    border: `1px solid ${accent}40`,
                    background: `${accent}12`,
                    borderRadius: 999,
                    padding: "6px 11px",
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 1.2,
                    color: accent,
                  }}
                >
                  {trade.directionLabel.toUpperCase()}
                </div>
                <div
                  style={{
                    display: "flex",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 999,
                    padding: "6px 11px",
                    fontSize: 10,
                    color: "#9a9d92",
                  }}
                >
                  {duration}
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                border: "1px solid rgba(255,255,255,0.09)",
                borderRadius: 24,
                padding: 14,
                background: "linear-gradient(180deg, rgba(18,28,21,0.9), rgba(7,10,8,0.98))",
              }}
            >
              <CandleChart
                candles={trade.chart.candles}
                entryIndex={trade.chart.entryIndex}
                exitIndex={trade.chart.exitIndex}
                decimals={decimals}
                accent={accent}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 9, fontSize: 10, color: "#8e9187" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 6, height: 6, borderRadius: 999, background: "#d7f36a" }} />
                Entry {price(trade.entryPrice, decimals)}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 6, height: 6, borderRadius: 999, background: accent }} />
                Exit {price(trade.exitPrice, decimals)}
              </div>
              <div style={{ display: "flex" }}>{trade.symbol}</div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 22 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#e8eadf" }}>Scan to open this trade.</div>
            <div style={{ fontSize: 12, color: "#8e9187" }}>Point your camera at the barcode to replay the candles.</div>
            <div style={{ display: "flex", marginTop: 2, fontSize: 14, fontWeight: 700, color: "#d7f36a" }}>
              {trade.shortUrl.replace(/^https?:\/\//, "")}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#ffffff",
              borderRadius: 16,
              padding: "9px 12px",
              minWidth: 430,
              minHeight: 78,
            }}
          >
            {trade.barcodeDataUrl ? (
              <img
                src={trade.barcodeDataUrl}
                alt={`Scannable barcode for ${trade.shortUrl}`}
                width={410}
                height={58}
                style={{ width: 410, height: 58, objectFit: "contain" }}
              />
            ) : (
              <div style={{ display: "flex", fontSize: 14, color: "#11150a" }}>{trade.reference}</div>
            )}
          </div>
        </div>
      </div>
    ),
    size
  );
}
