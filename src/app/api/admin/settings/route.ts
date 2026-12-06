import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin";
import { isSameOrigin } from "@/lib/auth";
import { appendAudit, getPlatformSettings, savePlatformSettings } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  signupEnabled: z.boolean().optional(),
  demoEnabled: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().min(1).max(240).optional(),
  maxBotsPerUser: z.number().int().min(1).max(5).optional(),
  startingBalance: z.number().min(100).max(100_000).optional(),
  minPayout: z.number().min(1.9).max(5).optional(),
  shareEnabled: z.boolean().optional(),
});

export async function GET() {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json({ settings: getPlatformSettings() });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const before = getPlatformSettings();
  const settings = savePlatformSettings(parsed.data);
  appendAudit({
    actor: admin.email,
    action: "platform_settings_updated",
    target: "platform:settings",
    meta: { before, after: settings },
  });
  return NextResponse.json({ ok: true, settings });
}
