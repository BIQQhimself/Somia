import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import {
  addNotification,
  createRun,
  getAccount,
  getProfile,
  getRiskSettings,
  getRunByBot,
  getPlatformSettings,
  listActiveRunsForUser,
  updateProfile,
  type ProfileRow,
} from "@/lib/db";
import { RISK_PRESETS, getBot } from "@/lib/bots";
import { getDerivTradingAccount } from "@/lib/deriv/store";
import { assertAccountEnabled, DerivSafetyError, validateStake } from "@/lib/deriv/safety";
import { requireDerivConfig, DerivServiceError } from "@/lib/deriv/service";
import { ensureEngine, practiceBalance } from "@/lib/engine";
import { hasValidatedComboForBot } from "@/lib/engine-v2/service";
import { baseStakeFor, HARD_CAPS, normalizeRiskSettings } from "@/lib/engine-v2/risk";
import { sendPushToUser } from "@/lib/push";

export const runtime = "nodejs";

const settingsSchema = z.object({
  stakeMode: z.enum(["fixed", "percent"]).optional(),
  stakeValue: z.number().positive().optional(),
  dailyLossLimitPct: z.number().positive().optional(),
  maxStakePerTrade: z.number().positive().optional(),
  maxConcurrentTrades: z.number().int().positive().optional(),
  maxExposurePct: z.number().positive().optional(),
  minPayout: z.number().positive().optional(),
});

const schema = z.object({
  riskTier: z.enum(["Conservative", "Balanced", "Bold"]).default("Balanced"),
  accountId: z.string().trim().max(80).optional(),
  confirmReal: z.boolean().optional(),
  settings: settingsSchema.optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { slug } = await context.params;
  const bot = getBot(slug);
  if (!bot) return NextResponse.json({ error: "Unknown bot" }, { status: 404 });

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid risk level." }, { status: 400 });
  }

  const profile = getProfile(user.id);
  if (!profile?.onboarded) {
    return NextResponse.json(
      { error: "onboarding_required", message: "Answer four quick questions first." },
      { status: 409 }
    );
  }

  const requestedAccount =
    parsed.data.accountId && parsed.data.accountId !== "simulated"
      ? getDerivTradingAccount(user.id, parsed.data.accountId)
      : undefined;
  const localPractice = getAccount(user.id);

  if (parsed.data.accountId && parsed.data.accountId !== "simulated" && !requestedAccount) {
    return NextResponse.json({ error: "account_missing", message: "That Deriv account is no longer linked." }, { status: 404 });
  }

  if (requestedAccount) {
    try {
      assertAccountEnabled({
        enabled: Boolean(requestedAccount.enabled),
        accountType: requestedAccount.account_type,
        realOptInAt: requestedAccount.real_opt_in_at,
      });
    } catch (error) {
      if (error instanceof DerivSafetyError) {
        return NextResponse.json({ error: error.code, message: error.safeMessage }, { status: 409 });
      }
      throw error;
    }
    if (requestedAccount.account_type === "real" && !parsed.data.confirmReal) {
      return NextResponse.json(
        {
          error: "real_confirmation_required",
          message: "Confirm real-money trading before starting this bot.",
        },
        { status: 409 }
      );
    }
  } else if (!localPractice) {
    return NextResponse.json(
      {
        error: "deriv_required",
        message: "Connect Deriv before starting a bot.",
      },
      { status: 409 }
    );
  }

  const active = listActiveRunsForUser(user.id);
  const platform = getPlatformSettings();
  const maxBots = platform.maxBotsPerUser;
  if (active.length >= maxBots) {
    return NextResponse.json(
      {
        error: "limit_reached",
        message: `You're running ${maxBots} bots — the maximum. Stop one to start another.`,
      },
      { status: 409 }
    );
  }

  if (getRunByBot(user.id, bot.slug)) {
    return NextResponse.json(
      { error: "already_running", message: `${bot.name} is already running.` },
      { status: 409 }
    );
  }

  if (requestedAccount?.account_type === "real" && !hasValidatedComboForBot(bot.slug)) {
    return NextResponse.json(
      {
        error: "real_validation_required",
        message:
          "Real trading is locked until a demo combo passes 500 trades, beats its random control, and passes out-of-sample validation.",
      },
      { status: 409 }
    );
  }

  const settings = normalizeRiskSettings({
    ...getRiskSettings(user.id),
    ...parsed.data.settings,
  });
  settings.minPayout = Math.max(bot.minPayout, settings.minPayout, platform.minPayout);
  const balance = requestedAccount?.balance ?? practiceBalance(user.id);
  const rawStake = baseStakeFor(settings, balance) * RISK_PRESETS[parsed.data.riskTier].stakeMultiplier;
  const hardCeiling = Math.min(
    settings.maxStakePerTrade,
    HARD_CAPS.maxStakePerTrade,
    balance * HARD_CAPS.maxStakePct
  );
  const stake = Math.round(Math.min(rawStake, hardCeiling) * 100) / 100;
  if (stake < HARD_CAPS.minStake) {
    return NextResponse.json(
      { error: "stake_below_minimum", message: `Stake must be at least ${HARD_CAPS.minStake}.` },
      { status: 409 }
    );
  }

  if (requestedAccount) {
    try {
      const config = requireDerivConfig(user.id);
      const check = validateStake({ stake, balance: requestedAccount.balance, config });
      if (!check.ok) {
        return NextResponse.json({ error: "stake_rejected", message: check.reason }, { status: 409 });
      }
    } catch (error) {
      if (error instanceof DerivServiceError) {
        return NextResponse.json({ error: error.code, message: error.safeMessage }, { status: 409 });
      }
      throw error;
    }
  }

  const run = createRun({
    userId: user.id,
    botSlug: bot.slug,
    riskTier: parsed.data.riskTier,
    stake,
    executionMode: requestedAccount ? "deriv" : "simulated",
    derivAccountId: requestedAccount?.account_id ?? null,
    settings,
  });

  addNotification({
    userId: user.id,
    kind: "started",
    title: `${bot.name} is on watch`,
    body: `Shared engine · ${parsed.data.riskTier.toLowerCase()} risk · ${
      requestedAccount
        ? `${requestedAccount.account_type === "real" ? "real" : "demo"} ${requestedAccount.account_id}`
        : "Somnia simulated practice (not live)"
    }. You can close the app — the engine will keep evaluating markets.`,
    meta: { runId: run.id, botSlug: bot.slug },
  });
  void sendPushToUser(user.id, {
    title: `${bot.name} started`,
    body: requestedAccount
      ? `Running on Deriv ${requestedAccount.account_type}. The shared engine will select markets.`
      : "Running in Somnia practice. Results are simulated, not live.",
    tag: `start-${bot.slug}`,
  });

  if (active.length + 1 >= maxBots) {
    const source = requestedAccount ? "deriv" : "simulated";
    const key = source === "deriv" ? "deriv_badges" : "badges";
    const badges: string[] = JSON.parse(profile[key] || "[]");
    if (!badges.includes("full_house")) {
      badges.push("full_house");
      updateProfile(user.id, { [key]: JSON.stringify(badges) } as Partial<ProfileRow>);
      addNotification({
        userId: user.id,
        kind: "badge",
        title: "Badge unlocked · Full House",
        body: "All five bots are working the night shift. Maximum coverage.",
        meta: { badgeId: "full_house", source },
      });
    }
  }

  ensureEngine();
  return NextResponse.json({ ok: true, runId: run.id, stake });
}
