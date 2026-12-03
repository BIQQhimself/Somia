import { logDerivEvent } from "./logging";
import type { DerivApiErrorBody, DerivTradingAccount } from "./types";

export class DerivRestError extends Error {
  code: string;
  status: number;
  safeMessage: string;
  retryable: boolean;
  constructor(input: {
    code: string;
    status?: number;
    safeMessage: string;
    message?: string;
    retryable?: boolean;
  }) {
    super(input.message ?? input.safeMessage);
    this.code = input.code;
    this.status = input.status ?? 0;
    this.safeMessage = input.safeMessage;
    this.retryable = Boolean(input.retryable);
    this.name = "DerivRestError";
  }
}

type RestOptions = {
  token: string;
  appId: string;
  apiBase: string;
  includeAppIdHeader?: boolean;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
};

export class DerivRestClient {
  private token: string;
  private appId: string;
  private apiBase: string;
  private includeAppIdHeader: boolean;
  private fetchImpl: typeof fetch;
  private sleep: (ms: number) => Promise<void>;
  private maxRetries: number;

  constructor(options: RestOptions) {
    this.token = options.token;
    this.appId = options.appId;
    this.apiBase = options.apiBase.replace(/\/$/, "");
    this.includeAppIdHeader = options.includeAppIdHeader ?? true;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.maxRetries = options.maxRetries ?? 2;
  }

  private headers(json = false) {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/json",
    };
    if (this.includeAppIdHeader) headers["Deriv-App-ID"] = this.appId;
    if (json) headers["Content-Type"] = "application/json";
    return headers;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    let attempt = 0;
    while (true) {
      let response: Response;
      try {
        response = await this.fetchImpl(`${this.apiBase}${path}`, {
          ...init,
          headers: { ...this.headers(Boolean(init?.body)), ...(init?.headers ?? {}) },
          cache: "no-store",
        });
      } catch (error) {
        if (attempt < this.maxRetries) {
          attempt += 1;
          await this.sleep(250 * 2 ** attempt + Math.floor(Math.random() * 200));
          continue;
        }
        logDerivEvent("warn", "rest_network_error", { path, error: (error as Error).message });
        throw new DerivRestError({
          code: "deriv_unreachable",
          safeMessage: "We couldn't reach Deriv. Check your connection and try again.",
          retryable: true,
        });
      }

      if (response.status === 429 && attempt < this.maxRetries) {
        const retryAfter = Number(response.headers.get("retry-after") ?? 0);
        attempt += 1;
        await this.sleep((retryAfter || 1) * 1000 + Math.floor(Math.random() * 250));
        continue;
      }

      if (!response.ok) {
        const raw = await response.text().catch(() => "");
        let body: DerivApiErrorBody = {};
        try {
          body = raw ? (JSON.parse(raw) as DerivApiErrorBody) : {};
        } catch {
          /* plain-text error */
        }
        const first = body.errors?.[0];
        const detail = first?.message || body.error?.message || raw.trim().slice(0, 200) || undefined;
        const code = first?.code || body.error?.code || `http_${response.status}`;
        logDerivEvent("warn", "rest_request_failed", {
          path,
          status: response.status,
          code,
        });
        if (response.status === 401) {
          throw new DerivRestError({
            code: "deriv_reconnect_required",
            status: 401,
            safeMessage: "Your Deriv session expired. Reconnect to continue.",
            message: detail,
          });
        }
        if (response.status === 403) {
          throw new DerivRestError({
            code: "deriv_scope_missing",
            status: 403,
            safeMessage: "Deriv did not grant the permissions Somnia needs. Reconnect and approve trading access.",
            message: detail,
          });
        }
        throw new DerivRestError({
          code,
          status: response.status,
          safeMessage:
            response.status >= 500
              ? "Deriv is temporarily unavailable. Try again shortly."
              : "Deriv couldn't complete that request.",
          message: detail,
          retryable: response.status >= 500 || response.status === 429,
        });
      }

      return (await response.json()) as T;
    }
  }

  async listAccounts(): Promise<DerivTradingAccount[]> {
    const payload = await this.request<{ data?: Array<Record<string, unknown>> }>(
      "/trading/v1/options/accounts"
    );
    return (payload.data ?? []).map((row) => ({
      accountId: String(row.account_id ?? ""),
      accountType: row.account_type === "real" ? "real" : "demo",
      currency: String(row.currency ?? "USD"),
      balance: Number(row.balance ?? 0),
      status: String(row.status ?? "unknown"),
      group: String(row.group ?? ""),
    }));
  }

  async createDemoAccount(input: { currency?: string; group?: string } = {}) {
    return this.request<{ data?: Record<string, unknown> | Array<Record<string, unknown>> }>(
      "/trading/v1/options/accounts",
      {
        method: "POST",
        body: JSON.stringify({
          currency: input.currency ?? "USD",
          group: input.group ?? "row",
          account_type: "demo",
        }),
      }
    );
  }

  async createOtp(accountId: string): Promise<string> {
    const payload = await this.request<{ data?: { url?: string } }>(
      `/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
      { method: "POST" }
    );
    const url = payload.data?.url;
    if (!url || !/^wss:\/\//i.test(url)) {
      throw new DerivRestError({
        code: "invalid_otp_response",
        safeMessage: "Deriv did not return a trading connection. Try again.",
      });
    }
    return url;
  }

}
