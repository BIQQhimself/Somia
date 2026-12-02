import assert from "node:assert/strict";
import test from "node:test";
import crypto from "node:crypto";
import {
  base64Url,
  buildAuthorizationUrl,
  createPkcePair,
  exchangeAuthorizationCode,
} from "../src/lib/deriv/oauth";

test("PKCE challenge is base64url(SHA256(verifier)) and state is random", () => {
  const bytes = Buffer.alloc(32, 7);
  const pair = createPkcePair((size) => bytes.subarray(0, size));
  assert.equal(pair.codeVerifier, base64Url(bytes));
  assert.equal(
    pair.codeChallenge,
    base64Url(crypto.createHash("sha256").update(pair.codeVerifier).digest())
  );
  assert.equal(pair.codeChallengeMethod, "S256");
  assert.ok(pair.state.length >= 43);
});

test("authorization URL contains every required OAuth + PKCE parameter", () => {
  const url = new URL(
    buildAuthorizationUrl({
      authorizeUrl: "https://auth.deriv.com/oauth2/auth",
      clientId: "app_new",
      redirectUri: "https://somnia.example/api/deriv/oauth/callback",
      scopes: "trade account_manage",
      state: "state-123",
      codeChallenge: "challenge-123",
    })
  );
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("client_id"), "app_new");
  assert.equal(url.searchParams.get("redirect_uri"), "https://somnia.example/api/deriv/oauth/callback");
  assert.equal(url.searchParams.get("scope"), "trade account_manage");
  assert.equal(url.searchParams.get("state"), "state-123");
  assert.equal(url.searchParams.get("code_challenge"), "challenge-123");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
});

test("token exchange posts form data from the backend and never exposes secrets", async () => {
  const captured: { url?: string; init?: RequestInit } = {};
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    captured.url = String(url);
    captured.init = init;
    return new Response(
      JSON.stringify({ access_token: "ory_at_secret", token_type: "Bearer", expires_in: 3600 }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const token = await exchangeAuthorizationCode({
    tokenUrl: "https://auth.deriv.com/oauth2/token",
    clientId: "app_new",
    code: "code-1",
    codeVerifier: "verifier-1",
    redirectUri: "https://somnia.example/api/deriv/oauth/callback",
    fetchImpl,
  });
  assert.equal(token.access_token, "ory_at_secret");
  assert.equal(captured.init?.method, "POST");
  const body = new URLSearchParams(String(captured.init?.body));
  assert.equal(body.get("grant_type"), "authorization_code");
  assert.equal(body.get("code"), "code-1");
  assert.equal(body.get("code_verifier"), "verifier-1");
  assert.equal(body.get("client_id"), "app_new");
  assert.equal(body.get("client_secret"), null);
  assert.equal(String((captured.init?.headers as Record<string, string>)["Content-Type"]), "application/x-www-form-urlencoded");
});

test("token exchange maps 401 to a safe reconnect message", async () => {
  const fetchImpl = (async () =>
    new Response(JSON.stringify({ error: "invalid_grant" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;

  await assert.rejects(
    () =>
      exchangeAuthorizationCode({
        tokenUrl: "https://auth.deriv.com/oauth2/token",
        clientId: "app_new",
        code: "bad",
        codeVerifier: "verifier",
        redirectUri: "https://somnia.example/api/deriv/oauth/callback",
        fetchImpl,
      }),
    (error: Error & { code?: string }) => {
      assert.equal(error.code, "invalid_grant");
      assert.match(error.message, /start the connection again/i);
      assert.doesNotMatch(error.message, /ory_at|verifier/i);
      return true;
    }
  );
});
