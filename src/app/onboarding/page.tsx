import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import type { RiskTier } from "@/lib/bots";

export const metadata = { title: "Set up your first bot" };
export const dynamic = "force-dynamic";

const RISKS: RiskTier[] = ["Conservative", "Balanced", "Bold"];

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ bot?: string; risk?: string; account?: string; real?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const risk = RISKS.includes(params.risk as RiskTier) ? (params.risk as RiskTier) : "Balanced";
  return (
    <OnboardingFlow
      botSlug={params.bot ?? "aurora"}
      risk={risk}
      accountId={params.account}
      real={params.real === "1"}
    />
  );
}
