import { getDerivConfig, isDerivConfigured } from "./config";
import { getActiveDerivAccount, getDerivConnection, listDerivTradingAccounts } from "./store";
import type { DerivTradingAccountRow } from "@/lib/db";

export type DerivAccountDTO = {
  accountId: string;
  accountType: "demo" | "real";
  currency: string;
  balance: number;
  status: string;
  enabled: boolean;
  realOptInAt: number | null;
  lastSyncedAt: number | null;
};

export type DerivConnectionDTO = {
  configured: boolean;
  authMethod: "oauth" | "pat" | null;
  status: "connected" | "reconnect_required" | "revoked" | "error" | "none";
  expiresAt: number | null;
  scopes: string | null;
  lastError: string | null;
  connectedAt: number | null;
  accounts: DerivAccountDTO[];
  activeAccountId: string | null;
  globalKillSwitch: boolean;
};

export function toDerivAccountDTO(row: DerivTradingAccountRow): DerivAccountDTO {
  return {
    accountId: row.account_id,
    accountType: row.account_type,
    currency: row.currency,
    balance: Math.round(row.balance * 100) / 100,
    status: row.status,
    enabled: Boolean(row.enabled),
    realOptInAt: row.real_opt_in_at,
    lastSyncedAt: row.last_synced_at,
  };
}

export function buildDerivDTO(userId: string): DerivConnectionDTO {
  const connection = getDerivConnection(userId);
  const configured = isDerivConfigured() || Boolean(connection);
  const accounts = listDerivTradingAccounts(userId).map(toDerivAccountDTO);
  const activeAccountId = getActiveDerivAccount(userId)?.account_id ?? null;
  let status: DerivConnectionDTO["status"] = "none";
  if (connection) {
    if (connection.status === "revoked") status = "revoked";
    else if (connection.status === "error") status = "error";
    else if (connection.expires_at <= Date.now()) status = "reconnect_required";
    else status = connection.status;
  }
  let globalKillSwitch = false;
  try {
    globalKillSwitch = getDerivConfig({ allowToken: true }).globalKillSwitch;
  } catch {
    globalKillSwitch = false;
  }
  return {
    configured,
    authMethod: connection?.auth_method ?? null,
    status,
    expiresAt: connection?.expires_at ?? null,
    scopes: connection?.scopes ?? null,
    lastError: connection?.last_error ?? null,
    connectedAt: connection?.created_at ?? null,
    accounts,
    activeAccountId,
    globalKillSwitch,
  };
}
