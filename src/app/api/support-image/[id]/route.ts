import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { canSeeThreadAs } from "@/lib/support/threads";

/** A support screenshot, for the people in that conversation and HQ. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getCurrentStaffSession();
  if (!session) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  const m = await asSystem("support-image", () =>
    prisma.supportMessage.findUnique({ where: { id }, select: { image: true, imageType: true, thread: { select: { companyId: true, staffUserId: true } } } }),
  );
  if (!m?.image || !m.imageType || !(await canSeeThreadAs(session, m.thread))) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(m.image), { headers: { "Content-Type": m.imageType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
