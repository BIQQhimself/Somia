import "server-only";
import { randomInt } from "node:crypto";
import { getAccount, saveAccount, type AccountRow } from "@/lib/db";
import type { AccountDTO, AccountMode } from "@/lib/types";

export function accountType(row: Pick<AccountRow, "is_virtual">): AccountMode {
  return row.is_virtual ? "practice" : "real";
}

export function toAccountDTO(row: AccountRow): AccountDTO {
  return {
    loginid: row.loginid,
    currency: row.currency,
    balance: row.balance,
    isVirtual: Boolean(row.is_virtual),
    mode: row.mode,
    activeMode: row.active_mode,
    accountType: accountType(row),
    tokenLast4: row.token_last4,
    connectedAt: row.connected_at,
  };
}

export function getAccountDTO(userId: string) {
  const row = getAccount(userId);
  return row ? toAccountDTO(row) : null;
}

export function createPracticeAccount(userId: string, balance = 1000) {
  const loginid = `DMO${randomInt(100000, 999999)}`;
  saveAccount(userId, {
    loginid,
    currency: "USD",
    balance,
    isVirtual: true,
    mode: "demo",
    activeMode: "practice",
    tokenCipher: null,
    tokenLast4: null,
  });
  return getAccount(userId)!;
}
