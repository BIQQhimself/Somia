import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getVapidPublicKey } from "@/lib/push";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ publicKey: getVapidPublicKey() });
}
