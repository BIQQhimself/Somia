import "server-only";
import { getBot } from "./bots";
import { getPlatformSettings, getRun, getTradeById } from "./db";
import { signShareToken, verifyShareToken } from "./crypto";
import { findMarket } from "./engine-v2/markets";
import { barcodePngDataUrl } from "./share-barcode";
import { buildShareChart } from "./share-chart";
import { shareReference, shortSharePath } from "./share-reference";
import type { SharedTrade } from "./share-types";

export type { SharedTrade };

const CONTRACT_LABELS: Record<string, string> = {
  CALL: "Rise",
  PUT: "Fall",
  DIGITEVEN: "Even",
  DIGITODD: "Odd",
  MULTUP: "Up",
  MULTDOWN: "Down",
};

const DIRECTION_LABELS: Record<string, string> = {
  up: "Long",
  down: "Short",
  rise: "Rise",
  fall: "Fall",
  even: "Even",
  odd: "Odd",
};

function titleCase(value: string) {
  return value
    .toLowerCase()
    .replace(/(^|[\s_-])([a-z])/g, (_, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`);
}

export function sharePathFor(tradeId: string) {
  return `/share/${signShareToken(tradeId)}`;
}

export async function getSharedTrade(
  token: string,
  origin = process.env.SOMNIA_PUBLIC_ORIGIN?.replace(/\/$/, "") || "https://somnia.app"
): Promise<SharedTrade | null> {
  if (!getPlatformSettings().shareEnabled) return null;
  const tradeId = verifyShareToken(token);
  if (!tradeId) return null;

  const trade = getTradeById(tradeId);
  if (!trade || !trade.closed_at || !trade.outcome || !trade.exit_price) return null;

  const reference = shareReference(token);
  const shortPath = shortSharePath(reference);
  const shortUrl = `${origin.replace(/\/$/, "")}${shortPath}`;
  const barcodeDataUrl = await barcodePngDataUrl(shortUrl).catch(() => "");
  const run = getRun(trade.run_id);
  const bot = getBot(run?.bot_slug ?? "") ?? null;
  const market = findMarket(trade.symbol);
  const contractLabel = trade.contract_type
    ? CONTRACT_LABELS[trade.contract_type] ?? titleCase(trade.contract_type)
    : titleCase(trade.direction);
  const isReal = trade.environment === "real";
  const sourceLabel = isReal
    ? "Deriv live"
    : trade.environment === "demo" || trade.broker === "deriv"
      ? "Deriv demo"
      : "Simulated";

  return {
    token,
    sharePath: sharePathFor(trade.id),
    shortPath,
    shortUrl,
    reference,
    barcodeDataUrl,
    bot,
    botName: bot?.name ?? "Somnia bot",
    symbol: trade.symbol,
    marketLabel: trade.market_label ?? market?.label ?? trade.symbol,
    contractType: trade.contract_type,
    contractLabel,
    direction: trade.direction,
    directionLabel: DIRECTION_LABELS[trade.direction] ?? titleCase(trade.direction),
    stake: trade.stake,
    entryPrice: trade.entry_price,
    exitPrice: trade.exit_price,
    pnl: trade.pnl,
    returnPct: trade.stake ? (trade.pnl / trade.stake) * 100 : 0,
    outcome: trade.outcome as "win" | "loss",
    signalQuality: Math.round(trade.signal_quality ?? 0),
    expectedPayout: trade.expected_payout,
    environment: trade.environment,
    broker: trade.broker,
    sourceLabel,
    isReal,
    openedAt: trade.opened_at,
    closedAt: trade.closed_at,
    durationSec: trade.duration_sec ?? Math.max(1, Math.round((trade.closed_at - trade.opened_at) / 1000)),
    chart: buildShareChart({
      tradeId: trade.id,
      entryPrice: trade.entry_price,
      exitPrice: trade.exit_price,
      openedAt: trade.opened_at,
      closedAt: trade.closed_at,
      volatility: market?.volatility ?? 0.0009,
      decimals: market?.decimals ?? 2,
    }),
  };
}
