import { NextResponse } from "next/server";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { getDerivTradingAccount, setActiveDerivAccount } from "@/lib/deriv/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ accountId: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { accountId } = await context.params;
  const account = getDerivTradingAccount(user.id, accountId);
  if (!account) return NextResponse.json({ error: "account_missing" }, { status: 404 });
  if (!account.enabled) {
    return NextResponse.json(
      { error: "account_disabled", message: "Enable this account before using it for bots." },
      { status: 409 }
    );
  }
  setActiveDerivAccount(user.id, accountId);
  return NextResponse.json({ ok: true });
}
