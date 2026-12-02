import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { getDerivTradingAccount, setActiveDerivAccount } from "@/lib/deriv/store";

export const runtime = "nodejs";

const schema = z.object({ accountId: z.string().min(1).max(80) });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const account = getDerivTradingAccount(user.id, parsed.data.accountId);
  if (!account) return NextResponse.json({ error: "account_missing" }, { status: 404 });
  if (!account.enabled) return NextResponse.json({ error: "account_disabled" }, { status: 409 });
  setActiveDerivAccount(user.id, parsed.data.accountId);
  return NextResponse.json({ ok: true });
}
