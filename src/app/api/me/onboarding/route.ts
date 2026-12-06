import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, isSameOrigin } from "@/lib/auth";
import { getAccount, getProfile, listRuns, setPracticeAccountBalance, updateProfile } from "@/lib/db";
import { createPracticeAccount } from "@/lib/account";
import { getDerivConnection } from "@/lib/deriv/store";

export const runtime = "nodejs";

const schema = z.object({
  experience: z.enum(["New", "Some", "Experienced"]),
  goal: z.enum(["Grow savings", "Extra income", "Learn trading"]),
  risk: z.enum(["Conservative", "Balanced", "Bold"]),
  capital: z.number().min(100).max(100_000),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Please answer each question." }, { status: 400 });
  }

  const profile = getProfile(user.id);
  if (!profile) return NextResponse.json({ error: "Profile missing" }, { status: 400 });

  const hasHistory = listRuns(user.id).length > 0;
  const derivConnected = Boolean(getDerivConnection(user.id));
  updateProfile(user.id, {
    onboarded: 1,
    experience: parsed.data.experience,
    goal: parsed.data.goal,
    risk_comfort: parsed.data.risk,
    capital: parsed.data.capital,
    ...(hasHistory || derivConnected ? {} : { starting_balance: parsed.data.capital }),
  });
  if (!hasHistory && !derivConnected) {
    if (getAccount(user.id)) setPracticeAccountBalance(user.id, parsed.data.capital);
    else createPracticeAccount(user.id, parsed.data.capital);
  }

  return NextResponse.json({ ok: true });
}
