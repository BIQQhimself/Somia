import { NextResponse } from "next/server";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { addNotification } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  addNotification({
    userId: user.id,
    kind: "system",
    title: "Notifications are on",
    body: "We'll only tap you on the shoulder when a bot needs your attention.",
  });
  await sendPushToUser(user.id, {
    title: "Somnia notifications are on",
    body: "Your bots can now reach you — even when the app is closed.",
    tag: "test",
  });
  return NextResponse.json({ ok: true });
}
