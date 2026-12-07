import { notFound, redirect } from "next/navigation";
import { signShareToken } from "@/lib/crypto";
import { getPlatformSettings, getTradeByShareCode } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ShortSharePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (!getPlatformSettings().shareEnabled) notFound();

  const trade = getTradeByShareCode(code);
  if (!trade || !trade.closed_at) notFound();

  redirect(`/share/${signShareToken(trade.id)}`);
}
