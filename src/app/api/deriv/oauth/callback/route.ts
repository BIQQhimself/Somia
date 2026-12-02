import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { decryptSecret, hashToken } from "@/lib/crypto";
import { getDerivConfig } from "@/lib/deriv/config";
import { exchangeAuthorizationCode } from "@/lib/deriv/oauth";
import { connectOAuthResult } from "@/lib/deriv/service";
import { consumeDerivOAuthState } from "@/lib/deriv/store";
import { logDerivEvent } from "@/lib/deriv/logging";
import { publicOrigin } from "@/lib/public-origin";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const base = publicOrigin(request);
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${base}/login?next=/app/profile`);

  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  if (error) {
    logDerivEvent("warn", "oauth_callback_denied", { userId: user.id, error });
    return NextResponse.redirect(`${base}/app/profile?deriv_error=access_denied`);
  }
  if (!state || !code) {
    return NextResponse.redirect(`${base}/app/profile?deriv_error=missing_code`);
  }

  const stored = consumeDerivOAuthState(hashToken(state));
  if (!stored || stored.user_id !== user.id) {
    logDerivEvent("warn", "oauth_state_invalid", { userId: user.id });
    return NextResponse.redirect(`${base}/app/profile?deriv_error=state_mismatch`);
  }

  try {
    const config = getDerivConfig();
    const verifier = decryptSecret(stored.verifier_cipher);
    const token = await exchangeAuthorizationCode({
      tokenUrl: config.tokenUrl,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      codeVerifier: verifier,
      redirectUri: stored.redirect_uri,
    });
    await connectOAuthResult({
      userId: user.id,
      token: token.access_token,
      expiresIn: token.expires_in,
      scope: token.scope,
    });
    logDerivEvent("info", "oauth_connected", { userId: user.id });
    return NextResponse.redirect(`${base}/app/profile?deriv=connected`);
  } catch (err) {
    const code = err instanceof Error && "code" in err ? String(err.code) : "oauth_failed";
    logDerivEvent("error", "oauth_callback_failed", { userId: user.id, code });
    return NextResponse.redirect(`${base}/app/profile?deriv_error=${encodeURIComponent(code)}`);
  }
}
