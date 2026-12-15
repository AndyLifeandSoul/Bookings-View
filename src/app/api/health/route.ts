import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 *
 * Railway calls this on every deploy and only sends traffic to the new
 * version once it answers 200, so a release that can't start (or can't
 * reach the database) never replaces the one that's running. That is what
 * makes a deploy zero-downtime for the venues. Answers nothing but ok or
 * not ok: no data, no version numbers, no sign-in needed.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("database check timed out")), 5000)),
    ]);
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
