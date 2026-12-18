import { NextRequest, NextResponse } from "next/server";
import { asSystem } from "@/lib/db/company-context";
import { prisma } from "@/lib/db/client";
import { logBookingEvent } from "@/lib/bookings/events";
import { readSnsNotification } from "@/lib/email/sns-webhook";
import { suppress } from "@/lib/email/suppression";

/**
 * SES sending events, from the bookmein-email-events topic
 * (SES_EVENTS_TOPIC_ARN), published by the configuration set every send
 * uses (SES_CONFIGURATION_SET).
 *
 * A hard bounce (the address doesn't exist) or a spam complaint puts the
 * address on the do-not-email list (EmailSuppression), which every send
 * checks first. Soft bounces (mailbox full, server down) are left alone:
 * SES retries those itself. When the email was about a booking (its
 * "booking" tag), the booking's history says so.
 */
export async function POST(request: NextRequest) {
  const sns = await readSnsNotification(request, process.env.SES_EVENTS_TOPIC_ARN);
  if ("response" in sns) return sns.response;
  return asSystem("email-events", () => handle(sns.message));
}

interface SesEvent {
  eventType?: string;
  notificationType?: string;
  mail?: { messageId?: string; tags?: Record<string, string[]> };
  bounce?: { bounceType?: string; bounceSubType?: string; bouncedRecipients?: { emailAddress?: string; diagnosticCode?: string }[] };
  complaint?: { complaintFeedbackType?: string; complainedRecipients?: { emailAddress?: string }[] };
}

async function handle(raw: string) {
  let e: SesEvent;
  try {
    e = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true, skipped: "not an event" });
  }
  const type = e.eventType ?? e.notificationType;
  const bookingId = e.mail?.tags?.booking?.[0];

  let reason: "bounce" | "complaint" | null = null;
  let addresses: { email: string; detail?: string }[] = [];
  if (type === "Bounce" && e.bounce?.bounceType === "Permanent") {
    reason = "bounce";
    addresses = (e.bounce.bouncedRecipients ?? [])
      .filter((r) => r.emailAddress)
      .map((r) => ({ email: r.emailAddress!, detail: [e.bounce?.bounceSubType, r.diagnosticCode].filter(Boolean).join(": ") }));
  } else if (type === "Complaint") {
    reason = "complaint";
    addresses = (e.complaint?.complainedRecipients ?? [])
      .filter((r) => r.emailAddress)
      .map((r) => ({ email: r.emailAddress!, detail: e.complaint?.complaintFeedbackType }));
  }
  if (!reason || addresses.length === 0) return NextResponse.json({ ok: true, skipped: type ?? "unknown" });

  for (const a of addresses) {
    const added = await suppress(a.email, reason, a.detail);
    if (added) console.warn(`[email-events] stopped emailing ${a.email}: ${reason}`);
  }

  if (bookingId && (await prisma.booking.findUnique({ where: { id: bookingId }, select: { id: true } }))) {
    const list = addresses.map((a) => a.email).join(", ");
    await logBookingEvent({
      bookingId,
      actor: "System",
      kind: reason === "bounce" ? "email_bounced" : "email_complaint",
      detail:
        reason === "bounce"
          ? `Email to ${list} bounced (the address doesn't work). No more emails will be sent to it.`
          : `${list} marked our email as spam. No more emails will be sent to it.`,
    });
  }
  return NextResponse.json({ ok: true, suppressed: addresses.length });
}
