import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, currentUser, isSameOrigin, rateLimit } from "@/lib/auth";
import { DerivServiceError, connectApiToken } from "@/lib/deriv/service";
import { logDerivEvent } from "@/lib/deriv/logging";

export const runtime = "nodejs";

const schema = z.object({
  token: z.string().trim().min(8).max(200),
  appId: z.string().trim().regex(/^[A-Za-z0-9]{1,32}$/).optional(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!rateLimit(clientKey(request, "deriv-token"), 8, 10 * 60_000).ok) {
    return NextResponse.json(
      { error: "rate_limited", message: "Too many connection attempts. Try again shortly." },
      { status: 429 }
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_token", message: "Paste a valid Deriv API token." },
      { status: 400 }
    );
  }

  try {
    const accounts = await connectApiToken({ userId: user.id, token: parsed.data.token, appId: parsed.data.appId });
    logDerivEvent("info", "api_token_connected", {
      userId: user.id,
      accounts: accounts.length,
    });
    return NextResponse.json({
      ok: true,
      accounts: accounts.map((account) => ({
        accountId: account.accountId,
        accountType: account.accountType,
        currency: account.currency,
      })),
    });
  } catch (error) {
    if (error instanceof DerivServiceError) {
      logDerivEvent("warn", "api_token_failed", { userId: user.id, code: error.code });
      return NextResponse.json({ error: error.code, message: error.safeMessage }, { status: 400 });
    }
    logDerivEvent("error", "api_token_unexpected", { userId: user.id });
    return NextResponse.json(
      { error: "deriv_connect_failed", message: "Deriv could not validate that token. Try again." },
      { status: 500 }
    );
  }
}
