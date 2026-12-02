import type { DerivConfig } from "./config";

export class DerivSafetyError extends Error {
  code: string;
  safeMessage: string;
  constructor(code: string, safeMessage: string) {
    super(safeMessage);
    this.code = code;
    this.safeMessage = safeMessage;
    this.name = "DerivSafetyError";
  }
}

export function validateStake(input: {
  stake: number;
  balance: number;
  config: Pick<DerivConfig, "minStake" | "maxStake" | "maxStakePct">;
}) {
  const stake = Math.round(input.stake * 100) / 100;
  if (!Number.isFinite(stake) || stake <= 0) {
    return { ok: false as const, reason: "Stake must be greater than zero.", max: 0 };
  }
  if (stake < input.config.minStake) {
    return {
      ok: false as const,
      reason: `Stake is below the Deriv minimum of ${input.config.minStake}.`,
      max: 0,
    };
  }
  const maxByBalance = Math.max(0, input.balance * input.config.maxStakePct);
  const max = Math.min(input.config.maxStake, maxByBalance);
  if (stake > max) {
    return {
      ok: false as const,
      reason: `Stake exceeds the safe limit of ${max.toFixed(2)} for this account.`,
      max,
    };
  }
  return { ok: true as const, stake, max };
}

export function assertAccountEnabled(input: {
  enabled: boolean;
  accountType: "demo" | "real";
  realOptInAt: number | null;
}) {
  if (!input.enabled) {
    throw new DerivSafetyError(
      "account_disabled",
      input.accountType === "real"
        ? "Real trading is off for this account. Enable it in Deriv accounts first."
        : "This Deriv account is disabled for bot trading."
    );
  }
  if (input.accountType === "real" && !input.realOptInAt) {
    throw new DerivSafetyError(
      "real_opt_in_required",
      "Real-money trading needs an explicit opt-in before a bot can start."
    );
  }
}

export function assertGlobalKillSwitch(active: boolean) {
  if (active) {
    throw new DerivSafetyError(
      "global_kill_switch",
      "Live trading is paused by the platform kill switch."
    );
  }
}
