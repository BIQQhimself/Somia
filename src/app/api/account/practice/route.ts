import { NextResponse } from "next/server";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { createPracticeAccount, getAccountDTO } from "@/lib/account";
import { getAccount } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (getAccount(user.id)) return NextResponse.json({ ok: true, account: getAccountDTO(user.id) });
  createPracticeAccount(user.id);
  return NextResponse.json({ ok: true, account: getAccountDTO(user.id) });
}
