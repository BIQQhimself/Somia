import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { addNotification, getProfile, listRuns, stopRun } from "@/lib/db";
import { getDerivConfig, isDerivConfigured, type DerivConfig } from "./config";
import { DerivRestClient } from "./rest";
import {
  deleteDerivConnection,
  getDerivConnection,
  getDerivTradingAccount,
  listDerivTradingAccounts,
  markDerivConnectionStatus,
  setActiveDerivAccount,
  setDerivTradingAccountEnabled,
  setDerivTradingAccountStatus,
  upsertDerivTradingAccount,
} from "./store";
import { DerivConnectionManager, derivConnectionManager } from "./ws";
import type { DerivTradingAccount } from "./types";

export class DerivServiceError extends Error {
  code: string;
  safeMessage: string;
  constructor(code: string, safeMessage: string) {
    super(safeMessage);
    this.code = code;
    this.safeMessage = safeMessage;
    this.name = "DerivServiceError";
  }
}

export function requireDerivConfig(): DerivConfig {
  try {
    return getDerivConfig();
  } catch {
    throw new DerivServiceError(
      "deriv_not_configured",
      "Deriv OAuth is not configured yet. Add the new App ID and redirect URI to the server environment."
    );
  }
}

export function getDecryptedDerivToken(userId: string) {
  const connection = getDerivConnection(userId);
  if (!connection || connection.status === "revoked") {
    throw new DerivServiceError("deriv_not_connected", "Connect your Deriv account first.");
  }
  if (connection.expires_at <= Date.now() || connection.status === "reconnect_required") {
    markDerivConnectionStatus(userId, "reconnect_required", "Deriv session expired.");
    throw new DerivServiceError(
      "deriv_reconnect_required",
      "Your Deriv session expired. Reconnect to continue."
    );
  }
  try {
    return decryptSecret(connection.access_token_cipher);
  } catch {
    markDerivConnectionStatus(userId, "reconnect_required", "Stored Deriv session could not be read.");
    throw new DerivServiceError(
      "deriv_reconnect_required",
      "Your Deriv session needs to be refreshed. Reconnect to continue."
    );
  }
}

export function restForUser(userId: string) {
  const config = requireDerivConfig();
  const token = getDecryptedDerivToken(userId);
  return new DerivRestClient({
    token,
    appId: config.clientId,
    apiBase: config.apiBase,
    includeAppIdHeader: config.includeAppIdHeader,
  });
}

export async function syncDerivAccounts(userId: string) {
  const rest = restForUser(userId);
  const accounts = await rest.listAccounts();
  const seen = new Set<string>();
  for (const account of accounts) {
    seen.add(account.accountId);
    upsertDerivTradingAccount({
      userId,
      accountId: account.accountId,
      accountType: account.accountType,
      currency: account.currency,
      balance: account.balance,
      status: account.status,
      group: account.group,
    });
  }
  for (const local of listDerivTradingAccounts(userId)) {
    if (seen.has(local.account_id)) continue;
    setDerivTradingAccountEnabled(userId, local.account_id, false);
    setDerivTradingAccountStatus(userId, local.account_id, "inactive");
  }
  const profile = getProfile(userId);
  const activeId = profile?.active_deriv_account_id ?? null;
  const activeLocal = activeId ? getDerivTradingAccount(userId, activeId) : null;
  if (!activeId || !activeLocal?.enabled || !accounts.some((account) => account.accountId === activeId)) {
    const enabledLocal = listDerivTradingAccounts(userId).filter((account) => account.enabled);
    const firstDemo = enabledLocal.find((account) => account.account_type === "demo");
    setActiveDerivAccount(userId, firstDemo?.account_id ?? enabledLocal[0]?.account_id ?? null);
  }
  return accounts;
}

export async function connectOAuthResult(input: {
  userId: string;
  token: string;
  expiresIn: number;
  scope?: string;
}) {
  const config = requireDerivConfig();
  const expiresAt = Date.now() + Math.max(60, input.expiresIn) * 1000;
  const { saveDerivConnection } = await import("./store");
  saveDerivConnection({
    userId: input.userId,
    tokenCipher: encryptSecret(input.token),
    expiresAt,
    scopes: input.scope ?? config.scopes,
    appId: config.clientId,
  });
  await syncDerivAccounts(input.userId);
}

export function connectionForAccount(userId: string, accountId: string) {
  const config = requireDerivConfig();
  const token = getDecryptedDerivToken(userId);
  const rest = new DerivRestClient({
    token,
    appId: config.clientId,
    apiBase: config.apiBase,
    includeAppIdHeader: config.includeAppIdHeader,
  });
  const manager: DerivConnectionManager = derivConnectionManager();
  const connection = manager.get({
    userId,
    accountId,
    getOtp: async () => {
      try {
        return await rest.createOtp(accountId);
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "deriv_reconnect_required") {
          markDerivConnectionStatus(userId, "reconnect_required", "Deriv session expired.");
        }
        throw error;
      }
    },
  });
  return { connection, rest, config };
}

export function accountForTrade(userId: string, accountId: string) {
  const account = getDerivTradingAccount(userId, accountId);
  if (!account) {
    throw new DerivServiceError("deriv_account_missing", "That Deriv account is not linked to Somnia.");
  }
  return account;
}

export function disconnectDerivForUser(userId: string) {
  const accounts = listDerivTradingAccounts(userId);
  const manager = derivConnectionManager();
  for (const account of accounts) manager.close(userId, account.account_id);

  const liveRuns = listRuns(userId).filter(
    (run) => run.status === "running" && run.execution_mode === "deriv"
  );
  for (const run of liveRuns) stopRun(run.id);
  if (liveRuns.length) {
    addNotification({
      userId,
      kind: "stopped",
      title: "Live bots stopped",
      body: "Deriv was disconnected. Open contracts settle on Deriv; no new live orders will be placed.",
    });
  }

  deleteDerivConnection(userId);
}

export function derivConfigured() {
  return isDerivConfigured();
}

export function accountBalanceLabel(account: DerivTradingAccount) {
  return `${account.currency} ${account.balance.toFixed(2)}`;
}
