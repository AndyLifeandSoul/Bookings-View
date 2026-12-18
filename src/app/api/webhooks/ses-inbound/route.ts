import { NextRequest, NextResponse } from "next/server";
import { simpleParser } from "mailparser";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { cleanInboundBody } from "@/lib/email/clean-inbound";
import { bookingIdFromReplyAddress, sendViaSes, sesConfigured } from "@/lib/email/ses";
import { isSnsUrl, verifySnsMessage, type SnsMessage } from "@/lib/email/sns";

/**
 * Guests' replies to booking emails sent through BookMeIn's own email
 * (Amazon SES, see lib/email/ses.ts).
 *
 * Every such email's reply address is unique to its booking
 * (r-<booking id>.<signature>@reply.bookmein.now). SES receives the reply
 * and hands it over through an SNS topic, which posts it here. This:
 *   1. checks Amazon's signature and that it's our topic (SES_INBOUND_TOPIC_ARN),
 *   2. works out the booking from the reply address (and its signature),
 *   3. files the reply in that booking's Messages tab, unread,
 *   4. forwards a copy to the venue's own email, so it shows in their
 *      inbox too (replying to that copy goes straight to the guest).
 * Spam or virus-flagged mail, and mail to any other address, is dropped.
 *
 * Runs "as system": the company is the booking's, found from the address.
 */
export async function POST(request: NextRequest) {
  const topicArn = process.env.SES_INBOUND_TOPIC_ARN;
  if (!topicArn) return NextResponse.json({ error: "Not set up." }, { status: 503 });

  let message: SnsMessage;
  try {
    message = JSON.parse(await request.text());
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  if (message.TopicArn !== topicArn || !(await verifySnsMessage(message))) {
    return NextResponse.json({ error: "Not from our topic." }, { status: 403 });
  }

  // The first time the topic is pointed here, Amazon asks us to confirm.
  if (message.Type === "SubscriptionConfirmation") {
    if (isSnsUrl(message.SubscribeURL)) await fetch(message.SubscribeURL!);
    return NextResponse.json({ ok: true, confirmed: true });
  }
  if (message.Type !== "Notification") return NextResponse.json({ ok: true });

  return asSystem("ses-inbound", () => fileReply(message.Message));
}

interface SesReceived {
  notificationType?: string;
  mail?: { messageId?: string; destination?: string[] };
  receipt?: { spamVerdict?: { status?: string }; virusVerdict?: { status?: string }; action?: { encoding?: string } };
  content?: string;
}

async function fileReply(raw: string) {
  let n: SesReceived;
  try {
    n = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true, skipped: "not an email" });
  }
  if (n.notificationType !== "Received" || !n.content || !n.mail?.messageId) {
    return NextResponse.json({ ok: true, skipped: "not an email" });
  }
  if (n.receipt?.spamVerdict?.status === "FAIL" || n.receipt?.virusVerdict?.status === "FAIL") {
    console.warn(`[ses-inbound] dropped ${n.mail.messageId}: spam or virus`);
    return NextResponse.json({ ok: true, skipped: "spam or virus" });
  }

  const bookingId = (n.mail.destination ?? []).map(bookingIdFromReplyAddress).find((id): id is string => !!id);
  if (!bookingId) return NextResponse.json({ ok: true, skipped: "not a reply address" });

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, bookingRef: true, date: true, startTime: true, venue: { select: { name: true, email: true, slug: true } } },
  });
  if (!booking) return NextResponse.json({ ok: true, skipped: "booking gone" });

  const sourceMessageId = `ses:${n.mail.messageId}`;
  if (await prisma.message.findUnique({ where: { sourceMessageId }, select: { id: true } })) {
    return NextResponse.json({ ok: true, skipped: "already filed" });
  }

  const mime = n.receipt?.action?.encoding === "BASE64" ? Buffer.from(n.content, "base64") : n.content;
  const parsed = await simpleParser(mime);
  const bodyText = parsed.text || (typeof parsed.html === "string" ? parsed.html.replace(/<[^>]+>/g, " ") : "") || "";
  const body = cleanInboundBody(bodyText).slice(0, 20000) || "(No text in this reply.)";
  const subject = parsed.subject?.slice(0, 300) || null;
  const from = parsed.from?.value?.[0];

  await prisma.$transaction([
    prisma.message.create({ data: { bookingId, direction: "INBOUND", subject, body, read: false, sourceMessageId } }),
    // Moves the booking to the top of the Messages list.
    prisma.booking.update({ where: { id: bookingId }, data: { updatedAt: new Date() } }),
  ]);

  // A copy for the venue's own inbox. Replying to it goes to the guest.
  if (booking.venue.email && sesConfigured()) {
    const staffUrl = (process.env.STAFF_APP_URL || "https://diary.bookmein.now").replace(/\/+$/, "");
    const ref = booking.bookingRef ?? booking.id;
    const who = from?.name || from?.address || "A guest";
    const res = await sendViaSes({
      fromName: `${who} via BookMeIn`,
      to: booking.venue.email,
      replyTo: from?.address ?? null,
      subject: `${subject ?? "Reply"} [${ref}]`,
      text:
        `${who}${from?.address ? ` (${from.address})` : ""} replied about booking ${ref} on ${booking.date.toISOString().slice(0, 10)} at ${booking.startTime}:\n\n` +
        `${body}\n\n` +
        `It's also in the booking's messages: ${staffUrl}/staff/${booking.venue.slug}/bookings/${booking.id}`,
    });
    if (!res.ok) console.warn(`[ses-inbound] copy to venue not sent for ${booking.id}: ${res.error}`);
  }

  return NextResponse.json({ ok: true, filed: bookingId });
}
