import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    {
      error: "oauth_required",
      message: "Somnia now connects to Deriv with OAuth.",
      oauthUrl: "/api/deriv/oauth/start",
    },
    { status: 410 }
  );
}
