import { BotConfigureFlow } from "@/components/bots/BotConfigureFlow";
import type { RiskTier } from "@/lib/bots";

export const dynamic = "force-dynamic";

export default async function BotConfigurePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ account?: string; risk?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const risk =
    query.risk === "Conservative" || query.risk === "Balanced" || query.risk === "Bold"
      ? (query.risk as RiskTier)
      : undefined;
  return <BotConfigureFlow slug={slug} initialAccountId={query.account} initialRisk={risk} />;
}
