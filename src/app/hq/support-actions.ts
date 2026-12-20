"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { sniffImageType } from "@/lib/images/sniff";
import { hqWatching } from "@/lib/support/hours";
import { emailRequester } from "@/lib/support/notify";
import type { ActionResult } from "@/components/action-form";

const STATUSES = ["OPEN", "WAITING", "RESOLVED"];

/**
 * HQ answers a conversation. Requests are always emailed to the person who
 * asked; chat replies only when they don't have the chat open.
 */
export async function hqReply(formData: FormData): Promise<ActionResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("threadId") ?? "");
  const body = String(formData.get("message") ?? "").trim().slice(0, 8000);
  if (!body) return { error: "Type a reply first." };
  const nextStatus = String(formData.get("status") ?? "WAITING");
  if (!STATUSES.includes(nextStatus)) return { error: "Unknown status." };
  let image: { image?: Uint8Array<ArrayBuffer>; imageType?: string } = {};
  const f = formData.get("screenshot");
  if (f && typeof f !== "string" && f.size > 0) {
    if (f.size > 5 * 1024 * 1024) return { error: "The screenshot must be 5MB or smaller." };
    const bytes = new Uint8Array(await f.arrayBuffer());
    const type = sniffImageType(bytes);
    if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") return { error: "The screenshot must be a PNG, JPG or WEBP image." };
    image = { image: bytes, imageType: type };
  }
  return asSystem("hq", async () => {
    const thread = await prisma.supportThread.findUnique({ where: { id }, include: { company: { select: { name: true } } } });
    if (!thread) return { error: "That conversation no longer exists." };
    const now = new Date();
    await prisma.supportThread.update({
      where: { id },
      data: { status: nextStatus, lastMessageAt: now, hqReadAt: now, messages: { create: { companyId: thread.companyId, fromHq: true, authorName: hq.name.split(" ")[0], body, ...image } } },
    });
    if (thread.kind === "REQUEST" || !hqWatching(thread.staffReadAt, now)) {
      await emailRequester(
        { id, kind: thread.kind, topic: thread.topic, subject: thread.subject, requesterName: thread.requesterName, requesterEmail: thread.requesterEmail, companyName: thread.company.name },
        body,
      );
    }
    revalidatePath(`/hq/support/${id}`);
    return undefined;
  });
}

export async function setThreadStatus(formData: FormData): Promise<void> {
  await requireHqSession();
  const id = String(formData.get("threadId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!STATUSES.includes(status)) return;
  await asSystem("hq", () => prisma.supportThread.update({ where: { id }, data: { status } }));
  revalidatePath(`/hq/support/${id}`);
  revalidatePath("/hq/support");
}
