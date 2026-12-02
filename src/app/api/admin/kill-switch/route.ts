import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin";
import { isSameOrigin } from "@/lib/auth";
import { appendAudit, setKillSwitch } from "@/lib/db";

export const runtime = "nodejs";

const schema = z.object({
  scope: z.enum(["global", "bot", "user"]),
  key: z.string().trim().min(1).max(80),
  enabled: z.boolean(),
  reason: z.string().trim().max(200).default(""),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  setKillSwitch(parsed.data);
  appendAudit({
    actor: admin.email,
    action: parsed.data.enabled ? "kill_switch_enabled" : "kill_switch_disabled",
    target: `${parsed.data.scope}:${parsed.data.key}`,
    meta: { reason: parsed.data.reason },
  });
  return NextResponse.json({ ok: true });
}
