import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, hashPassword, isSameOrigin, rateLimit, startSession } from "@/lib/auth";
import { createPracticeAccount } from "@/lib/account";
import { addNotification, createUser, findUserByEmail, findUserById, getPlatformSettings } from "@/lib/db";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  if (!rateLimit(clientKey(request, "signup"), 8, 10 * 60_000).ok) {
    return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
  }
  const settings = getPlatformSettings();
  if (!settings.signupEnabled) {
    return NextResponse.json({ error: "New signups are paused right now." }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a name, a valid email and a password of 8+ characters." },
      { status: 400 }
    );
  }

  const { name, email, password } = parsed.data;
  if (findUserByEmail(email)) {
    return NextResponse.json(
      { error: "An account with this email already exists. Try signing in." },
      { status: 409 }
    );
  }

  const userId = createUser({
    email,
    name,
    passwordHash: await hashPassword(password),
    capital: settings.startingBalance,
  });
  createPracticeAccount(userId, settings.startingBalance);
  const isOwner = findUserById(userId)?.role === "super_admin";
  addNotification({
    userId,
    kind: "welcome",
    title: isOwner ? "You own this Somnia" : "Welcome to Somnia",
    body: isOwner
      ? "Your account is the platform owner. Open the admin console to review users, risk controls and the audit log."
      : "Your practice account is ready. Pick a bot and let it work — or connect Deriv to trade on demo or real.",
  });
  await startSession(userId);

  return NextResponse.json({ ok: true });
}
