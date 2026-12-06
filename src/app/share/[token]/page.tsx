import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { TradeShareView } from "@/components/share/TradeShareView";
import { getSharedTrade } from "@/lib/share";
import { money } from "@/lib/utils";

export const dynamic = "force-dynamic";

function price(value: number, decimals: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const trade = await getSharedTrade(token);
  if (!trade) {
    return { title: "Shared result · Somnia", robots: { index: false, follow: false } };
  }

  const decimals = trade.chart.decimals;
  const duration = trade.durationSec < 60 ? `${trade.durationSec}s` : `${Math.round(trade.durationSec / 60)}m`;
  const title =
    trade.outcome === "win"
      ? `${trade.botName} turned ${money(trade.stake)} into ${money(trade.stake + trade.pnl)} on ${trade.marketLabel}`
      : `${trade.botName} closed a ${trade.marketLabel} trade in ${duration}`;
  const description = `Entry ${price(trade.entryPrice, decimals)} → exit ${price(trade.exitPrice, decimals)}. See the candle replay and start your own night shift with Somnia.`;
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol =
    requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (host?.startsWith("localhost") ? "http" : "https");
  const origin = process.env.SOMNIA_PUBLIC_ORIGIN?.replace(/\/$/, "") ?? (host ? `${protocol}://${host}` : "https://somnia.app");
  const canonical = `${origin}${trade.sharePath}`;
  const image = `${canonical}/opengraph-image`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      type: "website",
      url: canonical,
      images: [{ url: image, width: 1200, height: 630, alt: `${trade.botName} trade result on Somnia` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
    robots: { index: true, follow: true },
  };
}

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trade = await getSharedTrade(token);
  if (!trade) notFound();
  return <TradeShareView trade={trade} />;
}
