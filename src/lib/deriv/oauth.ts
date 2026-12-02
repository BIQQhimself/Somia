import crypto from "node:crypto";
import { logDerivEvent } from "./logging";
import type { DerivOAuthToken } from "./types";

export type PkcePair = {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  state: string;
};

export function base64Url(buffer: Buffer | Uint8Array) {
  return Buffer.from(buffer).toString("base64url");
}

export function createPkcePair(randomBytes = crypto.randomBytes) {
  const codeVerifier = base64Url(randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash("sha256").update(codeVerifier).digest());
  const state = base64Url(randomBytes(32));
  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: "S256" as const,
    state,
  };
}

export function buildAuthorizationUrl(input: {
  authorizeUrl: string;
  clientId: string;
  redirectUri: string;
  scopes: string;
  state: string;
  codeChallenge: string;
  prompt?: "registration";
}) {
  const url = new URL(input.authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", input.scopes);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (input.prompt) url.searchParams.set("prompt", input.prompt);
  return url.toString();
}

export class DerivOAuthError extends Error {
  code: string;
  safeMessage: string;
  constructor(code: string, safeMessage: string, message = safeMessage) {
    super(message);
    this.code = code;
    this.safeMessage = safeMessage;
    this.name = "DerivOAuthError";
  }
}

export async function exchangeAuthorizationCode(input: {
  tokenUrl: string;
  clientId: string;
  clientSecret?: string | null;
  code: string;
  codeVerifier: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<DerivOAuthToken> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: input.clientId,
    code: input.code,
    code_verifier: input.codeVerifier,
    redirect_uri: input.redirectUri,
  });
  if (input.clientSecret) body.set("client_secret", input.clientSecret);

  let response: Response;
  try {
    response = await (input.fetchImpl ?? fetch)(input.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body,
      cache: "no-store",
    });
  } catch (error) {
    logDerivEvent("warn", "oauth_token_network_error", { error: (error as Error).message });
    throw new DerivOAuthError(
      "deriv_unreachable",
      "We couldn't reach Deriv to finish connecting. Try again in a moment."
    );
  }

  if (!response.ok) {
    let code = "oauth_exchange_failed";
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload.error) code = payload.error;
    } catch {
      /* no body */
    }
    logDerivEvent("warn", "oauth_token_exchange_failed", { status: response.status, code });
    throw new DerivOAuthError(
      code,
      response.status === 401
        ? "Deriv rejected the authorization. Please start the connection again."
        : "Deriv couldn't finish the connection. Please try again."
    );
  }

  const token = (await response.json()) as Partial<DerivOAuthToken>;
  if (!token.access_token || !Number.isFinite(token.expires_in)) {
    throw new DerivOAuthError(
      "invalid_token_response",
      "Deriv returned an incomplete authorization. Please try again."
    );
  }
  return {
    access_token: token.access_token,
    token_type: token.token_type ?? "Bearer",
    expires_in: Number(token.expires_in),
    scope: token.scope,
  };
}
