import { decryptSecret, encryptSecret } from "@/lib/crypto";
import {
  addNotification,
  deleteNotificationsByTitles,
  getProfile,
  listRuns,
  stopRun,
} from "@/lib/db";
import { getDerivConfig, isDerivConfigured, type DerivConfig } from "./config";
import { DerivRestClient, DerivRestError } from "./rest";
import {
  deleteDerivConnection,
  getDerivConnection,
  getDerivTradingAccount,
  listDerivTradingAccounts,
  markDerivConnectionStatus,
  saveDerivConnection,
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

export function requireDerivConfig(userId?: string): DerivConfig {
  try {
    return getDerivConfig({ allowToken: Boolean(userId) });
  } catch {
    throw new DerivServiceError(
      "deriv_not_configured",
      "Deriv is not configured yet. Add a Deriv App ID to the server environment."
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
  const connection = getDerivConnection(userId);
  const config = requireDerivConfig(userId);
  const token = getDecryptedDerivToken(userId);
  return new DerivRestClient({
    token,
    appId: connection?.app_id || config.appId,
    apiBase: config.apiBase,
    includeAppIdHeader: connection?.auth_method === "pat" || config.includeAppIdHeader,
  });
}

function storeDerivAccounts(userId: string, accounts: DerivTradingAccount[]) {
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
}

function prepareDerivMode(userId: string) {
  deleteNotificationsByTitles(userId, ["Live bot stopped", "Live order not placed"]);
  const simulatedRuns = listRuns(userId).filter(
    (run) => run.status === "running" && run.execution_mode !== "deriv"
  );
  for (const run of simulatedRuns) stopRun(run.id);
  if (simulatedRuns.length) {
    addNotification({
      userId,
      kind: "stopped",
      title: "Practice bots stopped",
      body: "Deriv is connected, so Somnia switched to your linked account. Simulated runs were stopped to keep the dashboard free of practice data.",
      meta: { runIds: simulatedRuns.map((run) => run.id) },
    });
  }
}

export async function syncDerivAccounts(userId: string) {
  const rest = restForUser(userId);
  const accounts = await rest.listAccounts();
  storeDerivAccounts(userId, accounts);
  return accounts;
}

export async function connectApiToken(input: { userId: string; token: string; appId?: string }) {
  const config = getDerivConfig({ allowToken: true });
  const token = input.token.trim();
  if (!token) {
    throw new DerivServiceError("token_required", "Paste a Deriv API token to connect.");
  }
  const appId = input.appId?.trim() || config.appId;

  const rest = new DerivRestClient({
    token,
    appId,
    apiBase: config.apiBase,
    includeAppIdHeader: true,
  });

  let accounts: DerivTradingAccount[];
  try {
    accounts = await rest.listAccounts();
  } catch (error) {
    if (error instanceof DerivRestError) {
      const detail = (error.message ?? "").toLowerCase();
      if (detail.includes("invalid application")) {
        throw new DerivServiceError(
          "invalid_app_id",
          "That App ID doesn't match the token. Use the App ID from the same Deriv application that created the token."
        );
      }
      if (detail.includes("deriv-app-id header is required")) {
        throw new DerivServiceError(
          "app_id_required",
          "This token needs its Deriv App ID. Add the App ID from the application that created the token."
        );
      }
      if (error.status === 401 || error.code === "deriv_reconnect_required") {
        throw new DerivServiceError(
          "invalid_token",
          "Deriv rejected that API token. Check that it is active and has the trade scope."
        );
      }
      if (error.status === 403) {
        throw new DerivServiceError(
          "token_scope_missing",
          "That token is missing the trade permission. Create a new token with Read and Trade enabled."
        );
      }
      if (error.code === "deriv_unreachable") {
        throw new DerivServiceError(
          "deriv_unreachable",
          "We couldn't reach Deriv. Check the server connection and try again."
        );
      }
    }
    throw new DerivServiceError("deriv_connect_failed", "Deriv could not validate that token. Try again.");
  }

  if (!accounts.length) {
    throw new DerivServiceError(
      "no_trading_account",
      "That token has no Deriv Options account. Create a demo account on Deriv and try again."
    );
  }

  saveDerivConnection({
    userId: input.userId,
    tokenCipher: encryptSecret(token),
    expiresAt: Date.now() + 10 * 365 * 86_400_000,
    scopes: "trade",
    appId,
    authMethod: "pat",
  });
  storeDerivAccounts(input.userId, accounts);
  prepareDerivMode(input.userId);

  addNotification({
    userId: input.userId,
    kind: "started",
    title: "Deriv connected",
    body: `Linked ${accounts.length} account${accounts.length === 1 ? "" : "s"}. Demo trading is enabled; real trading stays off until you opt in.`,
    meta: { accounts: accounts.map((account) => account.accountId) },
  });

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
  saveDerivConnection({
    userId: input.userId,
    tokenCipher: encryptSecret(input.token),
    expiresAt,
    scopes: input.scope ?? config.scopes,
    appId: config.appId,
    authMethod: "oauth",
  });
  prepareDerivMode(input.userId);
  await syncDerivAccounts(input.userId);
}

export function connectionForAccount(userId: string, accountId: string) {
  const stored = getDerivConnection(userId);
  const config = requireDerivConfig(userId);
  const token = getDecryptedDerivToken(userId);
  const rest = new DerivRestClient({
    token,
    appId: stored?.app_id || config.appId,
    apiBase: config.apiBase,
    includeAppIdHeader: stored?.auth_method === "pat" || config.includeAppIdHeader,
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
