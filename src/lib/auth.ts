import "server-only";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { createSession, deleteSession, getSessionUser, type UserRow } from "./db";

export const SESSION_COOKIE = "somnia_session";
const SESSION_TTL = 1000 * 60 * 60 * 24 * 30;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 11);
}

export async function verifyPassword(password: string, hash: string | null) {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

export async function startSession(userId: string) {
  const token = createSession(userId, SESSION_TTL);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL / 1000,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) deleteSession(token);
  store.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<UserRow | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return getSessionUser(token);
}

// Simple in-memory limiter. Good enough for a single-instance deployment.
type Bucket = { count: number; resetAt: number };
type GlobalLimiter = typeof globalThis & { __somniaLimiter?: Map<string, Bucket> };

export function rateLimit(key: string, limit: number, windowMs: number) {
  const globalRef = globalThis as GlobalLimiter;
  if (!globalRef.__somniaLimiter) globalRef.__somniaLimiter = new Map();
  const buckets = globalRef.__somniaLimiter;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }
  bucket.count += 1;
  return { ok: bucket.count <= limit, remaining: Math.max(0, limit - bucket.count) };
}

export function clientKey(request: Request, scope: string) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
