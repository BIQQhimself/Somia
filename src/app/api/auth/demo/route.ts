import { NextResponse } from "next/server";
import { clientKey, isSameOrigin, rateLimit, startSession } from "@/lib/auth";
import { createUser, findUserByEmail, getPlatformSettings } from "@/lib/db";
import { seedDemoWorkspace } from "@/lib/demo";

export const runtime = "nodejs";

const NAMES = ["Alex Rivers", "Jamie Cole", "Morgan Lee", "Avery Stone", "Riley James"];

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  if (!rateLimit(clientKey(request, "demo"), 6, 10 * 60_000).ok) {
    return NextResponse.json({ error: "Too many demo sessions. Try again shortly." }, { status: 429 });
  }
  const settings = getPlatformSettings();
  if (!settings.demoEnabled) {
    return NextResponse.json({ error: "Demo sessions are paused right now." }, { status: 403 });
  }

  let email = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    email = `demo.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 7)}@somnia.demo`;
    if (!findUserByEmail(email)) break;
  }

  const userId = createUser({
    email,
    name: NAMES[Math.floor(Math.random() * NAMES.length)],
    passwordHash: null,
    capital: settings.startingBalance,
  });
  seedDemoWorkspace(userId, settings.startingBalance);
  await startSession(userId);

  return NextResponse.json({ ok: true });
}
