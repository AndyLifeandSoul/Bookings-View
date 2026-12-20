import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { sendViaSes } from "@/lib/email/ses";
import { staffAppUrl } from "@/lib/app-url";
import { topicLabel } from "./hours";

const FROM = { fromName: "Book Me In support", fromAddress: "support@bookmein.now" };

export async function supportEmails(): Promise<string[]> {
  const s = await asSystem("support", () => prisma.hqSetting.findUnique({ where: { id: "hq" }, select: { supportEmails: true } }));
  return (s?.supportEmails ?? "andy@appright.co.uk")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

interface ThreadInfo {
  id: string;
  kind: string;
  topic: string;
  subject: string;
  requesterName: string;
  requesterEmail: string;
  companyName: string;
  venueName?: string | null;
}

/** Tells HQ about a new request, a follow-up, or a chat message nobody at HQ is watching. Never fails the caller. */
export async function emailHq(thread: ThreadInfo, body: string, what: "new" | "follow-up" | "chat"): Promise<void> {
  const link = `${staffAppUrl()}/hq/support/${thread.id}`;
  const heading = what === "new" ? "New support request" : what === "chat" ? "New chat message" : "Reply from the venue";
  const text = [
    `${heading} from ${thread.requesterName} (${thread.requesterEmail}), ${thread.companyName}${thread.venueName ? `, ${thread.venueName}` : ""}.`,
    `Topic: ${topicLabel(thread.topic)}`,
    "",
    body,
    "",
    `Answer it in HQ: ${link}`,
  ].join("\n");
  for (const to of await supportEmails()) {
    const res = await sendViaSes({ ...FROM, to, subject: `[Support] ${thread.companyName}: ${thread.subject}`, text, replyTo: thread.requesterEmail }).catch((e) => ({ ok: false, error: String(e) }));
    if (!res.ok) console.error("[support] couldn't email HQ", res);
  }
}

/** Tells the person who asked that support has replied, with a link back to the conversation. */
export async function emailRequester(thread: ThreadInfo, body: string): Promise<void> {
  const [replyTo] = await supportEmails();
  const text = [
    `Hi ${thread.requesterName.split(" ")[0]},`,
    "",
    `Book Me In support has replied about "${thread.subject}":`,
    "",
    body,
    "",
    `See the conversation and reply: ${staffAppUrl()}/support/${thread.id}`,
  ].join("\n");
  const res = await sendViaSes({ ...FROM, to: thread.requesterEmail, subject: `Re: ${thread.subject}`, text, replyTo: replyTo ?? null }).catch((e) => ({ ok: false, error: String(e) }));
  if (!res.ok) console.error("[support] couldn't email the requester", res);
}
