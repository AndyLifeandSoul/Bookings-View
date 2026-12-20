import type { LiveSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { isHq } from "@/lib/hq/is-hq-email";

/** A thread this login may see: its own company's, and for venue (STAFF) logins only ones they started. HQ sees every thread. */
export async function threadForSession(session: LiveSession, id: string) {
  const thread = await prisma.supportThread.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" }, select: { id: true, fromHq: true, authorName: true, body: true, imageType: true, createdAt: true } }, company: { select: { name: true } } },
  });
  if (!thread) return null;
  if (thread.companyId !== session.companyId) return null;
  if (session.role === "STAFF" && thread.staffUserId !== session.staffUserId) return null;
  return thread;
}

/** Whether this login may see a message's screenshot. */
export async function canSeeThreadAs(session: LiveSession, thread: { companyId: string; staffUserId: string | null }): Promise<boolean> {
  if (!session.viewingAs && (await isHq(session))) return true;
  if (thread.companyId !== session.companyId) return false;
  return session.role !== "STAFF" || thread.staffUserId === session.staffUserId;
}
