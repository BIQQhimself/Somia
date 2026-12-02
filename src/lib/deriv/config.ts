import type { DerivAccountType } from "./types";

export const DERIV_AUTHORIZE_URL = "https://auth.deriv.com/oauth2/auth";
export const DERIV_TOKEN_URL = "https://auth.deriv.com/oauth2/token";
export const DERIV_API_BASE = "https://api.derivws.com";

export type DerivConfig = {
  clientId: string;
  appId: string;
  clientSecret: string | null;
  redirectUri: string;
  apiBase: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string;
  includeAppIdHeader: boolean;
  globalKillSwitch: boolean;
  minStake: number;
  maxStake: number;
  maxStakePct: number;
};

export class DerivConfigError extends Error {
  code = "deriv_not_configured";
  constructor(message = "Deriv OAuth is not configured on this server.") {
    super(message);
    this.name = "DerivConfigError";
  }
}

function numberFromEnv(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function getDerivConfig(options: { allowToken?: boolean } = {}): DerivConfig {
  const clientId = process.env.DERIV_CLIENT_ID?.trim();
  const redirectUri = process.env.DERIV_OAUTH_REDIRECT_URI?.trim();
  const appId =
    process.env.DERIV_APP_ID?.trim() || clientId || process.env.DERIV_DEFAULT_APP_ID?.trim() || "1089";
  if (!options.allowToken && (!clientId || !redirectUri)) {
    throw new DerivConfigError(
      "Deriv OAuth is not configured. Set DERIV_CLIENT_ID and DERIV_OAUTH_REDIRECT_URI."
    );
  }
  return {
    clientId: clientId || appId,
    appId,
    clientSecret: process.env.DERIV_OAUTH_CLIENT_SECRET?.trim() || null,
    redirectUri: redirectUri || "",
    apiBase: process.env.DERIV_API_BASE?.trim() || DERIV_API_BASE,
    authorizeUrl: process.env.DERIV_AUTHORIZE_URL?.trim() || DERIV_AUTHORIZE_URL,
    tokenUrl: process.env.DERIV_TOKEN_URL?.trim() || DERIV_TOKEN_URL,
    scopes: process.env.DERIV_SCOPES?.trim() || "trade",
    includeAppIdHeader:
      options.allowToken || process.env.DERIV_SEND_APP_ID_HEADER === "1",
    globalKillSwitch: process.env.DERIV_GLOBAL_KILL_SWITCH === "1",
    minStake: numberFromEnv("DERIV_MIN_STAKE", 0.35),
    maxStake: numberFromEnv("DERIV_MAX_STAKE", 50),
    maxStakePct: numberFromEnv("DERIV_MAX_STAKE_PCT", 0.05),
  };
}

export function isDerivConfigured() {
  try {
    getDerivConfig();
    return true;
  } catch {
    return false;
  }
}

export function accountTypeLabel(accountType: DerivAccountType) {
  return accountType === "real" ? "Real" : "Demo";
}
