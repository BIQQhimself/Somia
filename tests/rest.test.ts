import assert from "node:assert/strict";
import test from "node:test";
import { DerivRestClient, DerivRestError } from "../src/lib/deriv/rest";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("REST sends OAuth bearer and Deriv-App-ID headers", async () => {
  let headers: Record<string, string> = {};
  const client = new DerivRestClient({
    token: "ory_at_secret",
    appId: "app_new",
    apiBase: "https://api.test",
    includeAppIdHeader: true,
    fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
      headers = init?.headers as Record<string, string>;
      return json({
        data: [
          {
            account_id: "VRTC123",
            account_type: "demo",
            currency: "USD",
            balance: 1000,
            status: "active",
            group: "row",
          },
        ],
      });
    }) as typeof fetch,
  });
  const accounts = await client.listAccounts();
  assert.equal(headers.Authorization, "Bearer ory_at_secret");
  assert.equal(headers["Deriv-App-ID"], "app_new");
  assert.deepEqual(accounts[0], {
    accountId: "VRTC123",
    accountType: "demo",
    currency: "USD",
    balance: 1000,
    status: "active",
    group: "row",
  });
});

test("REST maps 401 to reconnect required without leaking the token", async () => {
  const client = new DerivRestClient({
    token: "ory_at_secret",
    appId: "app_new",
    apiBase: "https://api.test",
    fetchImpl: (async () => json({ errors: [{ code: "InvalidToken", message: "bad token" }] }, 401)) as typeof fetch,
  });
  await assert.rejects(
    () => client.listAccounts(),
    (error: Error & { code?: string; safeMessage?: string }) => {
      assert.equal(error.code, "deriv_reconnect_required");
      assert.match(String(error.safeMessage), /reconnect/i);
      assert.doesNotMatch(String(error.safeMessage), /ory_at_secret/);
      return true;
    }
  );
});

test("REST retries a 429 once and then succeeds", async () => {
  let calls = 0;
  const client = new DerivRestClient({
    token: "token",
    appId: "app",
    apiBase: "https://api.test",
    sleep: async () => undefined,
    fetchImpl: (async () => {
      calls += 1;
      if (calls === 1) return new Response("{}", { status: 429, headers: { "Retry-After": "0" } });
      return json({ data: [] });
    }) as typeof fetch,
  });
  assert.deepEqual(await client.listAccounts(), []);
  assert.equal(calls, 2);
});

test("OTP response requires a wss URL and is not returned in errors", async () => {
  const client = new DerivRestClient({
    token: "token",
    appId: "app",
    apiBase: "https://api.test",
    fetchImpl: (async () => json({ data: { url: "https://not-a-socket" } })) as typeof fetch,
  });
  await assert.rejects(
    () => client.createOtp("VRTC123"),
    (error: Error & { code?: string }) => {
      assert.equal(error.code, "invalid_otp_response");
      assert.doesNotMatch(error.message, /not-a-socket/);
      return true;
    }
  );
});
