import dns from "node:dns/promises";
import { getDerivConfig } from "./config";
import { DerivRestClient } from "./rest";
import { getDecryptedDerivToken } from "./service";
import { getDerivConnection, getDerivTradingAccount } from "./store";
import type { DerivDiagnostic, DerivDiagnosticStep } from "./types";
import { DerivConnection } from "./ws";

function step(
  name: DerivDiagnosticStep["step"],
  ok: boolean,
  message: string,
  code?: string
): DerivDiagnosticStep {
  return { step: name, ok, message, code };
}

export async function diagnoseDerivAccount(userId: string, accountId: string): Promise<DerivDiagnostic> {
  const steps: DerivDiagnosticStep[] = [];
  const storedConnection = getDerivConnection(userId);
  let config;
  try {
    config = getDerivConfig({ allowToken: Boolean(storedConnection) });
    steps.push(
      step(
        "config",
        true,
        storedConnection?.auth_method === "pat"
          ? "Deriv API token connection is present."
          : "Deriv OAuth configuration is present."
      )
    );
  } catch {
    steps.push(
      step(
        "config",
        false,
        "Deriv is not configured. Add a Deriv App ID or connect an API token.",
        "deriv_not_configured"
      )
    );
    return { ok: false, checkedAt: Date.now(), steps };
  }

  const account = getDerivTradingAccount(userId, accountId);
  if (!account) {
    steps.push(step("account", false, "That Deriv account is not linked to this Somnia user.", "account_missing"));
    return { ok: false, checkedAt: Date.now(), steps };
  }
  steps.push(
    step(
      "account",
      true,
      `${account.account_type === "real" ? "Real" : "Demo"} account ${account.account_id} is linked.`
    )
  );

  try {
    const host = new URL(config.apiBase).hostname;
    await dns.lookup(host);
    steps.push(step("dns", true, `DNS resolved ${host}.`));
  } catch {
    steps.push(step("dns", false, "DNS could not resolve Deriv's API host.", "dns_failed"));
    return { ok: false, checkedAt: Date.now(), steps };
  }

  let rest: DerivRestClient;
  try {
    const token = getDecryptedDerivToken(userId);
    rest = new DerivRestClient({
      token,
      appId: storedConnection?.app_id || config.appId,
      apiBase: config.apiBase,
      includeAppIdHeader: storedConnection?.auth_method === "pat" || config.includeAppIdHeader,
    });
    const accounts = await rest.listAccounts();
    const found = accounts.find((item) => item.accountId === accountId);
    steps.push(
      step(
        "rest",
        Boolean(found),
        found
          ? "Deriv REST returned the linked account and balance."
          : "Deriv REST worked, but this account was not in the response.",
        found ? undefined : "account_not_in_rest"
      )
    );
    if (!found) return { ok: false, checkedAt: Date.now(), steps };
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "rest_failed";
    steps.push(
      step(
        "rest",
        false,
        code === "deriv_reconnect_required"
          ? "Deriv rejected the session. Reconnect the account."
          : "Deriv REST could not be reached or returned an error.",
        code
      )
    );
    return { ok: false, checkedAt: Date.now(), steps };
  }

  let otpUrl: string;
  try {
    otpUrl = await rest.createOtp(accountId);
    steps.push(step("otp", true, "Deriv issued a fresh one-time trading URL."));
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "otp_failed";
    steps.push(step("otp", false, "Deriv did not issue a trading connection.", code));
    return { ok: false, checkedAt: Date.now(), steps };
  }

  const connection = new DerivConnection({
    accountId,
    getOtp: async () => otpUrl,
    requestTimeoutMs: 10_000,
    pingIntervalMs: 60_000,
  });
  try {
    await connection.connect();
    steps.push(step("websocket", true, "Deriv's authenticated trading socket opened."));
  } catch {
    steps.push(
      step(
        "websocket",
        false,
        "The authenticated trading socket did not open. The OTP may have expired or the network blocked WebSockets.",
        "ws_failed"
      )
    );
  } finally {
    connection.close();
  }

  return { ok: steps.every((item) => item.ok), checkedAt: Date.now(), steps };
}
