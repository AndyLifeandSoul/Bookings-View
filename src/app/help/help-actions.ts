"use server";

import { getCurrentStaffSession } from "@/lib/auth/session";
import { helpArticle } from "@/lib/help/articles";
import { recordHelpFeedback } from "@/lib/help/stats";

/** "Did this solve it?" from an article. */
export async function helpFeedback(slug: string, helpful: boolean): Promise<void> {
  const session = await getCurrentStaffSession();
  if (!session || session.viewingAs || !helpArticle(slug)) return;
  await recordHelpFeedback(slug, helpful);
}
