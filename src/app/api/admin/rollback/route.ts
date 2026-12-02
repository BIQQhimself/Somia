import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin";
import { isSameOrigin } from "@/lib/auth";
import { rollbackParameterSet } from "@/lib/db";

export const runtime = "nodejs";

const schema = z.object({ id: z.string().trim().min(1).max(80) });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const result = rollbackParameterSet(parsed.data.id, admin.email);
  if (!result) return NextResponse.json({ error: "parameter_set_missing" }, { status: 404 });
  return NextResponse.json({ ok: true, version: result.version });
}
