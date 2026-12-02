import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { encryptSecret, hashToken } from "@/lib/crypto";
import { getDerivConfig } from "@/lib/deriv/config";
import { buildAuthorizationUrl, createPkcePair } from "@/lib/deriv/oauth";
import { createDerivOAuthState } from "@/lib/deriv/store";
import { logDerivEvent } from "@/lib/deriv/logging";
import { publicOrigin } from "@/lib/public-origin";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.redirect(`${publicOrigin(request)}/login?next=/app/profile`);
  }
  let config;
  try {
    config = getDerivConfig();
  } catch {
    return NextResponse.redirect(`${publicOrigin(request)}/app/profile?deriv=not_configured`);
  }

  const pkce = createPkcePair();
  createDerivOAuthState({
    state: hashToken(pkce.state),
    userId: user.id,
    verifierCipher: encryptSecret(pkce.codeVerifier),
    redirectUri: config.redirectUri,
  });

  const url = buildAuthorizationUrl({
    authorizeUrl: config.authorizeUrl,
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    scopes: config.scopes,
    state: pkce.state,
    codeChallenge: pkce.codeChallenge,
  });
  logDerivEvent("info", "oauth_started", { userId: user.id });
  return NextResponse.redirect(url);
}
