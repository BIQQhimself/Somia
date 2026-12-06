import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clientKey,
  isSameOrigin,
  rateLimit,
  startSession,
  verifyPassword,
} from "@/lib/auth";
import { findUserByEmail, touchUserLogin } from "@/lib/db";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  if (!rateLimit(clientKey(request, "login"), 12, 10 * 60_000).ok) {
    return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const user = findUserByEmail(parsed.data.email);
  const valid = user ? await verifyPassword(parsed.data.password, user.password_hash) : false;
  if (!user || !valid) {
    return NextResponse.json({ error: "Those details don't match an account." }, { status: 401 });
  }
  if (user.status !== "active") {
    return NextResponse.json(
      { error: "This account is paused. Contact Somnia support." },
      { status: 403 }
    );
  }

  await startSession(user.id);
  touchUserLogin(user.id);
  return NextResponse.json({ ok: true });
}
