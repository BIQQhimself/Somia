import { NextResponse } from "next/server";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { listPushSubscriptions, removePushSubscription } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
  if (!body?.endpoint) return NextResponse.json({ error: "Missing endpoint" }, { status: 400 });

  const owned = listPushSubscriptions(user.id).some((sub) => sub.endpoint === body.endpoint);
  if (owned) removePushSubscription(body.endpoint);
  return NextResponse.json({ ok: true });
}
