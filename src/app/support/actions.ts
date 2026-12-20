"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { sniffImageType } from "@/lib/images/sniff";
import { chatAvailable, hqWatching, TOPICS } from "@/lib/support/hours";
import { emailHq } from "@/lib/support/notify";
import { threadForSession } from "@/lib/support/threads";
import { canUseVenue } from "@/lib/staff/venue-access";
import type { ActionResult } from "@/components/action-form";

async function session() {
  const s = await getCurrentStaffSession();
  if (!s) redirect("/login");
  return s;
}

/** An optional screenshot from the form: a PNG, JPG or WEBP up to 5MB. */
async function screenshot(formData: FormData): Promise<{ image?: Uint8Array<ArrayBuffer>; imageType?: string } | { error: string }> {
  const f = formData.get("screenshot");
  if (!f || typeof f === "string" || f.size === 0) return {};
  if (f.size > 5 * 1024 * 1024) return { error: "The screenshot must be 5MB or smaller." };
  const bytes = new Uint8Array(await f.arrayBuffer());
  const type = sniffImageType(bytes);
  if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") return { error: "The screenshot must be a PNG, JPG or WEBP image." };
  return { image: bytes, imageType: type };
}

async function venueFor(s: Awaited<ReturnType<typeof session>>, slug: string) {
  if (!slug) return null;
  const v = await prisma.venue.findFirst({ where: { slug, companyId: s.companyId }, select: { id: true, name: true } });
  return v && (await canUseVenue(s, v.id)) ? v : null;
}

/** The contact form: becomes a request in HQ's Support, emailed to the support addresses. */
export async function sendSupportRequest(formData: FormData): Promise<ActionResult> {
  const s = await session();
  const topic = String(formData.get("topic") ?? "");
  if (!TOPICS.some((t) => t.key === topic)) return { error: "Pick what it's about." };
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 140);
  const body = String(formData.get("message") ?? "").trim().slice(0, 8000);
  if (!subject || !body) return { error: "Add a subject and tell us what's happening." };
  const shot = await screenshot(formData);
  if ("error" in shot) return shot;
  const venue = await venueFor(s, String(formData.get("venue") ?? ""));

  const thread = await prisma.supportThread.create({
    data: {
      companyId: s.companyId,
      venueId: venue?.id ?? s.venueId,
      staffUserId: s.staffUserId,
      requesterName: s.name,
      requesterEmail: s.email,
      kind: "REQUEST",
      topic,
      subject,
      staffReadAt: new Date(),
      messages: { create: { companyId: s.companyId, authorName: s.name, body, ...shot } },
    },
    select: { id: true, company: { select: { name: true } } },
  });
  await emailHq({ id: thread.id, kind: "REQUEST", topic, subject, requesterName: s.name, requesterEmail: s.email, companyName: thread.company.name, venueName: venue?.name ?? s.venueName }, body, "new");
  redirect(`/support/${thread.id}?sent=1`);
}

/** Starts a live chat, if HQ is online and it's within chat hours. */
export async function startChat(formData: FormData): Promise<ActionResult> {
  const s = await session();
  const body = String(formData.get("message") ?? "").trim().slice(0, 4000);
  if (!body) return { error: "Type your question first." };
  const settings = await asSystem("support", () => prisma.hqSetting.findUnique({ where: { id: "hq" } }));
  const now = new Date();
  if (!chatAvailable(settings?.chatOnline ?? false, now)) return { error: "Chat has just closed. Send it as a request instead and we'll email you back." };
  const venue = await venueFor(s, String(formData.get("venue") ?? ""));
  const subject = body.length > 80 ? `${body.slice(0, 77)}...` : body;
  const thread = await prisma.supportThread.create({
    data: {
      companyId: s.companyId,
      venueId: venue?.id ?? s.venueId,
      staffUserId: s.staffUserId,
      requesterName: s.name,
      requesterEmail: s.email,
      kind: "CHAT",
      topic: "QUESTION",
      subject,
      staffReadAt: now,
      messages: { create: { companyId: s.companyId, authorName: s.name, body } },
    },
    select: { id: true, company: { select: { name: true } } },
  });
  if (!hqWatching(settings?.hqSeenAt ?? null, now)) {
    await emailHq({ id: thread.id, kind: "CHAT", topic: "QUESTION", subject, requesterName: s.name, requesterEmail: s.email, companyName: thread.company.name, venueName: venue?.name ?? s.venueName }, body, "chat");
  }
  redirect(`/support/${thread.id}`);
}

/** A message in an existing conversation. Reopens it if it was waiting or resolved. */
export async function sendSupportMessage(formData: FormData): Promise<ActionResult> {
  const s = await session();
  const thread = await threadForSession(s, String(formData.get("threadId") ?? ""));
  if (!thread) return { error: "That conversation no longer exists." };
  const body = String(formData.get("message") ?? "").trim().slice(0, 8000);
  if (!body) return { error: "Type a message first." };
  const shot = await screenshot(formData);
  if ("error" in shot) return shot;
  const now = new Date();
  await prisma.supportThread.update({
    where: { id: thread.id },
    data: { status: "OPEN", lastMessageAt: now, staffReadAt: now, messages: { create: { companyId: s.companyId, authorName: s.name, body, ...shot } } },
  });
  const settings = await asSystem("support", () => prisma.hqSetting.findUnique({ where: { id: "hq" }, select: { hqSeenAt: true } }));
  if (thread.kind === "REQUEST" || !hqWatching(settings?.hqSeenAt ?? null, now)) {
    await emailHq(
      { id: thread.id, kind: thread.kind, topic: thread.topic, subject: thread.subject, requesterName: thread.requesterName, requesterEmail: thread.requesterEmail, companyName: thread.company.name },
      body,
      thread.kind === "CHAT" ? "chat" : "follow-up",
    );
  }
  revalidatePath(`/support/${thread.id}`);
}
