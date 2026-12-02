import { NextResponse } from "next/server";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { syncDerivAccounts } from "@/lib/deriv/service";
import { DerivRestError } from "@/lib/deriv/rest";
import { DerivServiceError } from "@/lib/deriv/service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const accounts = await syncDerivAccounts(user.id);
    return NextResponse.json({ ok: true, accounts });
  } catch (error) {
    if (error instanceof DerivServiceError) {
      return NextResponse.json({ error: error.code, message: error.safeMessage }, { status: 409 });
    }
    if (error instanceof DerivRestError) {
      return NextResponse.json(
        { error: error.code, message: error.safeMessage },
        { status: error.status === 401 ? 401 : 502 }
      );
    }
    return NextResponse.json(
      { error: "sync_failed", message: "Couldn't refresh Deriv accounts right now." },
      { status: 502 }
    );
  }
}
