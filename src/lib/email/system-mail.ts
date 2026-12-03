import { prisma } from "@/lib/db/client";
import { sendVenueMail } from "@/lib/email/send";

/**
 * The mailbox app emails (password resets, alerts) are sent from:
 * SYSTEM_MAIL_FROM when it's set, otherwise the login's own venue mailbox,
 * otherwise the first venue that has one. Mail goes out through the same
 * Microsoft 365 connection as guest emails.
 */
export async function systemMailbox(venueId?: string | null): Promise<string | null> {
  const configured = process.env.SYSTEM_MAIL_FROM?.trim();
  if (configured) return configured;
  if (venueId) {
    const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { email: true } });
    if (venue?.email) return venue.email;
  }
  const any = await prisma.venue.findFirst({ where: { active: true, email: { not: null } }, orderBy: { name: "asc" }, select: { email: true } });
  return any?.email ?? null;
}

export async function sendSystemMail(params: { to: string; subject: string; text: string; html?: string; venueId?: string | null }): Promise<boolean> {
  const mailbox = await systemMailbox(params.venueId);
  if (!mailbox) {
    console.error("[system-mail] no mailbox to send from; set SYSTEM_MAIL_FROM");
    return false;
  }
  const result = await sendVenueMail({ mailbox, to: params.to, subject: params.subject, text: params.text, html: params.html });
  if (!result.ok) console.error("[system-mail] send failed", result.error);
  return result.ok;
}
