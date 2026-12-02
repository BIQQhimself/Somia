import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { diagnoseDerivAccount } from "@/lib/deriv/diagnostics";

export const runtime = "nodejs";

const schema = z.object({ accountId: z.string().min(1).max(80) });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const diagnostic = await diagnoseDerivAccount(user.id, parsed.data.accountId);
  return NextResponse.json(diagnostic, { headers: { "Cache-Control": "no-store" } });
}
