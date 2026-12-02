import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin";
import { isSameOrigin } from "@/lib/auth";
import { reviewParameterProposal } from "@/lib/db";

export const runtime = "nodejs";

const schema = z.object({ status: z.enum(["approved", "rejected"]) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const { id } = await context.params;
  const result = reviewParameterProposal(id, parsed.data.status, admin.email);
  if (!result) return NextResponse.json({ error: "proposal_not_pending" }, { status: 409 });
  return NextResponse.json({ ok: true, activatedVersion: result.activated?.version ?? null });
}
