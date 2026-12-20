import { NextRequest, NextResponse } from "next/server";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { helpArticle } from "@/lib/help/articles";
import { recordHelpFeedback } from "@/lib/help/stats";
import { isHqEmail } from "@/lib/hq/is-hq-email";

/** "Did this solve it?" from a guide article. Always answers 200 so the page never minds. */
export async function POST(request: NextRequest) {
  const session = await getCurrentStaffSession();
  const body = (await request.json().catch(() => ({}))) as { slug?: string; helpful?: boolean };
  const slug = String(body.slug ?? "");
  if (session && !session.viewingAs && !isHqEmail(session.email) && helpArticle(slug)) {
    await recordHelpFeedback(slug, body.helpful === true);
  }
  return NextResponse.json({ ok: true });
}
