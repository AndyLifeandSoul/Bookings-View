import type { LiveSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { chatAvailable, hqWatching } from "./hours";
import { emailHq } from "./notify";

/** Whether chat is open right now: HQ online, inside chat hours. */
export async function chatIsOpen(now = new Date()): Promise<boolean> {
  const s = await asSystem("support", () => prisma.hqSetting.findUnique({ where: { id: "hq" }, select: { chatOnline: true } }));
  return chatAvailable(s?.chatOnline ?? false, now);
}

/** This login's live chat from the last 12 hours that isn't resolved, if any. */
export async function currentChat(session: LiveSession) {
  return prisma.supportThread.findFirst({
    where: { companyId: session.companyId, staffUserId: session.staffUserId, kind: "CHAT", status: { not: "RESOLVED" }, lastMessageAt: { gte: new Date(Date.now() - 12 * 3600_000) } },
    orderBy: { lastMessageAt: "desc" },
    select: {
      id: true,
      status: true,
      lastMessageAt: true,
      staffReadAt: true,
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, fromHq: true, authorName: true, body: true, createdAt: true } },
    },
  });
}

/**
 * A chat message from a venue login: starts a chat if there's none open
 * (only while chat is open), otherwise adds to it. Emails HQ when nobody
 * there has Support open.
 */
export async function sendChatMessage(session: LiveSession, body: string, page?: string | null): Promise<{ ok: true; threadId: string } | { ok: false; error: string }> {
  const text = body.trim().slice(0, 4000);
  if (!text) return { ok: false, error: "Type a message first." };
  const now = new Date();
  const existing = await currentChat(session);
  const settings = await asSystem("support", () => prisma.hqSetting.findUnique({ where: { id: "hq" }, select: { chatOnline: true, hqSeenAt: true } }));
  if (!existing && !chatAvailable(settings?.chatOnline ?? false, now)) return { ok: false, error: "Chat has just closed. Send it as a request and we'll reply by email." };

  const company = await asSystem("support", () => prisma.company.findUnique({ where: { id: session.companyId }, select: { name: true } }));
  let threadId: string;
  if (existing) {
    await prisma.supportThread.update({
      where: { id: existing.id },
      data: { status: "OPEN", lastMessageAt: now, staffReadAt: now, messages: { create: { companyId: session.companyId, authorName: session.name, body: text } } },
    });
    threadId = existing.id;
  } else {
    const subject = text.length > 80 ? `${text.slice(0, 77)}...` : text;
    const t = await prisma.supportThread.create({
      data: {
        companyId: session.companyId,
        venueId: session.venueId,
        staffUserId: session.staffUserId,
        requesterName: session.name,
        requesterEmail: session.email,
        kind: "CHAT",
        topic: "QUESTION",
        subject,
        staffReadAt: now,
        messages: { create: { companyId: session.companyId, authorName: session.name, body: page ? `${text}\n\n(Asked from ${page})` : text } },
      },
      select: { id: true },
    });
    threadId = t.id;
  }
  if (!hqWatching(settings?.hqSeenAt ?? null, now)) {
    await emailHq(
      { id: threadId, kind: "CHAT", topic: "QUESTION", subject: text.slice(0, 80), requesterName: session.name, requesterEmail: session.email, companyName: company?.name ?? "A venue", venueName: session.venueName },
      text,
      "chat",
    );
  }
  return { ok: true, threadId };
}
