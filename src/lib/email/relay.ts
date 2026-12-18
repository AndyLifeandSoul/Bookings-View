import { NextResponse } from "next/server";
import { simpleParser, type ParsedMail } from "mailparser";
import MailComposer from "nodemailer/lib/mail-composer";
import { prisma } from "@/lib/db/client";
import { logBookingEvent } from "@/lib/bookings/events";
import { cleanInboundBody } from "./clean-inbound";
import { customerReplyAddress, ensureReplyTokens, parseReplyAddress, venueReplyAddress } from "./reply-tokens";
import { isAutomatic, isFromVenue, isSpamOrVirus, relayExpired } from "./relay-rules";
import { readRawEmail } from "./s3-mail";
import { displayName, replyDomain, sendRawViaSes, sesFromAddress, type SesResult } from "./ses";
import { isSuppressed } from "./suppression";

/**
 * The email relay's work for one received email (see
 * app/webhooks/inbound-email for the rules). Reading S3 and sending can be
 * swapped out so it can be checked without Amazon.
 */
export interface RelayDeps {
  readRaw: (bucket: string, key: string) => Promise<Buffer>;
  sendRaw: (params: { raw: Buffer; to: string; bookingId?: string | null }) => Promise<SesResult>;
}
const realDeps: RelayDeps = { readRaw: readRawEmail, sendRaw: sendRawViaSes };

interface SesVerdict {
  status?: string;
}
interface SesReceived {
  notificationType?: string;
  mail?: { messageId?: string; source?: string; destination?: string[] };
  receipt?: {
    recipients?: string[];
    spamVerdict?: SesVerdict;
    virusVerdict?: SesVerdict;
    spfVerdict?: SesVerdict;
    dkimVerdict?: SesVerdict;
    dmarcVerdict?: SesVerdict;
    action?: { type?: string; bucketName?: string; objectKey?: string };
  };
}

const ok = (result: Record<string, unknown>) => NextResponse.json({ ok: true, ...result });

function header(parsed: ParsedMail, name: string): string | undefined {
  const v = parsed.headers.get(name);
  if (v == null) return undefined;
  if (typeof v === "string") return v;
  if (typeof v === "object" && "value" in v && typeof (v as { value: unknown }).value === "string") return (v as { value: string }).value;
  if (typeof v === "object" && "text" in v) return String((v as { text: unknown }).text);
  return String(v);
}

export async function relayReceivedEmail(raw: string, deps: RelayDeps = realDeps) {
  let n: SesReceived;
  try {
    n = JSON.parse(raw);
  } catch {
    return ok({ skipped: "not an email" });
  }
  const messageId = n.mail?.messageId;
  if (n.notificationType !== "Received" || !messageId) return ok({ skipped: "not an email" });

  // Which relay address it was sent to (the first of ours, if several).
  const target = [...(n.receipt?.recipients ?? []), ...(n.mail?.destination ?? [])]
    .map(parseReplyAddress)
    .find((a): a is NonNullable<typeof a> => !!a);
  if (!target) return ok({ skipped: "not a relay address" });

  const booking = await prisma.booking.findUnique({
    where: target.side === "c" ? { customerReplyToken: target.token } : { venueReplyToken: target.token },
    select: {
      id: true,
      bookingRef: true,
      date: true,
      customerName: true,
      customerEmail: true,
      venue: { select: { name: true, email: true, notificationEmail: true } },
    },
  });
  if (!booking) return ok({ skipped: "unknown address" });

  const sourceMessageId = `ses:${messageId}`;
  if (await prisma.message.findUnique({ where: { sourceMessageId }, select: { id: true } })) {
    return ok({ skipped: "already handled" });
  }

  const fromGuest = target.side === "c";
  const who = fromGuest ? "the guest" : "the venue";
  const drop = async (reason: string, detail: string) => {
    await logBookingEvent({ bookingId: booking.id, actor: "System", kind: "email_dropped", detail });
    return ok({ skipped: reason });
  };

  if (isSpamOrVirus(n.receipt)) {
    return drop("spam or virus", `An email from ${who} wasn't passed on: Amazon marked it as spam or a virus.`);
  }

  const action = n.receipt?.action;
  if (action?.type !== "S3" || !action.bucketName || !action.objectKey) {
    console.error(`[inbound-email] ${messageId}: no S3 location in the notification`);
    return drop("no S3 copy", `An email from ${who} couldn't be read (no stored copy).`);
  }
  let parsed: ParsedMail;
  try {
    parsed = await simpleParser(await deps.readRaw(action.bucketName, action.objectKey));
  } catch (err) {
    console.error(`[inbound-email] ${messageId}: couldn't read from S3`, err);
    return NextResponse.json({ error: "Couldn't read the email." }, { status: 502 });
  }

  const sender = parsed.from?.value?.[0]?.address?.toLowerCase();
  // Our own mail coming back round (a forwarding loop): never relay it.
  if (sender && (sender.endsWith(`@${replyDomain()}`) || sender === sesFromAddress().toLowerCase())) {
    return drop("loop", "An email to this booking's relay address wasn't passed on: it came from Book Me In itself.");
  }
  if (isAutomatic((name) => header(parsed, name))) {
    return drop("automatic", `An automatic reply from ${who}${parsed.subject ? ` ("${parsed.subject.slice(0, 80)}")` : ""} wasn't passed on.`);
  }
  if (!fromGuest && !isFromVenue({ from: sender, venueEmails: [booking.venue.email, booking.venue.notificationEmail], receipt: n.receipt })) {
    return drop("not the venue", `An email to the guest from ${sender ?? "an unknown sender"} wasn't passed on: it didn't come from the venue's email.`);
  }

  const text = parsed.text || (typeof parsed.html === "string" ? parsed.html.replace(/<[^>]+>/g, " ") : "") || "";
  const body = cleanInboundBody(text).slice(0, 20000) || "(No text in this email.)";
  const subject = parsed.subject?.slice(0, 300) || null;

  // Logged first: the row also stops Amazon's retries relaying it twice.
  const logged = await prisma.message.create({
    data: {
      bookingId: booking.id,
      direction: fromGuest ? "INBOUND" : "OUTBOUND",
      kind: fromGuest ? null : "reply",
      subject,
      body,
      read: !fromGuest,
      sourceMessageId,
    },
    select: { id: true },
  });
  if (fromGuest) await prisma.booking.update({ where: { id: booking.id }, data: { updatedAt: new Date() } });

  const to = fromGuest ? booking.venue.email : booking.customerEmail;
  const notRelayed = async (why: string) => {
    await logBookingEvent({ bookingId: booking.id, actor: "System", kind: "email_kept", detail: `An email from ${who} was saved here but not passed on: ${why}` });
    return ok({ logged: booking.id, relayed: false });
  };
  if (relayExpired(booking.date)) return notRelayed("it's more than 30 days after the booking.");
  if (!to) return notRelayed(fromGuest ? "the venue has no email address set." : "the booking has no guest email.");
  if (await isSuppressed(to)) return notRelayed(`${to} bounced or reported our email as spam before.`);

  const tokens = await ensureReplyTokens(booking.id);
  if (!tokens) return notRelayed("the booking's relay addresses couldn't be made.");
  const from = fromGuest
    ? `${displayName(`${booking.customerName || "Guest"} via Book Me In`)} <${venueReplyAddress(tokens.venue)}>`
    : `${displayName(booking.venue.name)} <${customerReplyAddress(tokens.customer)}>`;

  const mime = await new MailComposer({
    from,
    to,
    subject: parsed.subject || (fromGuest ? `Message about booking ${booking.bookingRef ?? ""}`.trim() : `Message from ${booking.venue.name}`),
    text: parsed.text || undefined,
    html: typeof parsed.html === "string" ? parsed.html : undefined,
    inReplyTo: parsed.inReplyTo,
    references: parsed.references,
    attachments: parsed.attachments.map((a) => ({
      filename: a.filename,
      content: a.content,
      contentType: a.contentType,
      cid: a.cid,
      contentDisposition: a.contentDisposition === "inline" ? "inline" : "attachment",
    })),
    headers: booking.bookingRef ? { "X-BookMeIn-Booking": booking.bookingRef } : undefined,
  })
    .compile()
    .build();

  const sent = await deps.sendRaw({ raw: mime, to, bookingId: booking.id });
  if (!sent.ok) {
    // Undo the log so Amazon's retry gets a clean second go.
    await prisma.message.delete({ where: { id: logged.id } }).catch(() => null);
    console.error(`[inbound-email] ${messageId}: relay to ${fromGuest ? "venue" : "guest"} failed: ${sent.error}`);
    return NextResponse.json({ error: "Couldn't pass it on." }, { status: 502 });
  }

  await logBookingEvent({
    bookingId: booking.id,
    actor: fromGuest ? "Guest" : "Venue",
    kind: "email_relayed",
    detail: fromGuest ? "The guest emailed; passed on to the venue's inbox." : "The venue emailed the guest from its inbox; passed on.",
  });
  return ok({ logged: booking.id, relayed: true });
}
