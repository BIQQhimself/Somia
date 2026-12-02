import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { listNotifications, unreadNotificationCount } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  return NextResponse.json(
    {
      notifications: listNotifications(user.id, 40).map((notification) => ({
        ...notification,
        meta: JSON.parse(notification.meta || "{}"),
        read: Boolean(notification.read),
      })),
      unread: unreadNotificationCount(user.id),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
