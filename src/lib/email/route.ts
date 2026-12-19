import { prisma } from "../db/client";
import { sesConfigured } from "./ses";
import { customerReplyAddress, ensureReplyTokens, venueReplyAddress } from "./reply-tokens";

/**
 * Which way an email goes out.
 *
 * - "ses": BookMeIn's own email (Amazon SES), from bookings@bookmein.now
 *   under the venue's name. The default for every company. With the relay
 *   on (SES_RELAY=on), guest emails about a booking carry Reply-To
 *   c-<token> and venue alerts carry Reply-To v-<token>, so replies are
 *   relayed (and logged on the booking) without either side seeing the
 *   other's address. Without it, Reply-To is the venue's own email.
 * - "own": the company's own Microsoft 365, sending as the venue's mailbox.
 *   Only when the company is switched to it (Company.ownMicrosoft365, set
 *   from /hq, or OWN_MICROSOFT_365_COMPANIES), which is how a company is
 *   moved back off SES.
 * - "none": nothing set up, so nothing is sent.
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */
export type MailRoute =
  | { kind: "own" }
  | { kind: "ses"; fromName: string; replyTo: string | null; bookingId: string | null }
  | { kind: "none" };

export async function mailRoute(params: {
  mailbox: string;
  /** A guest email about this booking: Reply-To is the guest's relay address. */
  bookingId?: string;
  /** A venue alert about this booking: Reply-To is the venue's relay address. */
  venueAlertFor?: string;
}): Promise<MailRoute> {
  const mailbox = params.mailbox.trim();
  const aboutBooking = params.bookingId || params.venueAlertFor || null;
  const venueSelect = { name: true, email: true, company: { select: { id: true, ownMicrosoft365: true } } } as const;
  const venue = aboutBooking
    ? (await prisma.booking.findUnique({ where: { id: aboutBooking }, select: { venue: { select: venueSelect } } }))?.venue
    : mailbox
      ? await prisma.venue.findFirst({ where: { email: { equals: mailbox, mode: "insensitive" } }, select: venueSelect })
      : null;

  // Not about a venue at all: BookMeIn's own mail (sign-in emails, alerts).
  if (!venue) {
    if (sesConfigured()) return { kind: "ses", fromName: "Book Me In", replyTo: null, bookingId: null };
    return mailbox ? { kind: "own" } : { kind: "none" };
  }

  // The emergency way back, without /hq: company ids listed in
  // OWN_MICROSOFT_365_COMPANIES (comma-separated) use their own Microsoft 365.
  const forcedOwn = (process.env.OWN_MICROSOFT_365_COMPANIES ?? "").split(",").map((s) => s.trim()).includes(venue.company.id);
  const own = venue.company.ownMicrosoft365 || forcedOwn;
  if (own || !sesConfigured()) {
    return own && (venue.email || mailbox) ? { kind: "own" } : { kind: "none" };
  }

  // Replies go straight to the venue's own inbox (and the Messages tab via
  // the inbox check) until the relay is switched on with SES_RELAY=on, which
  // needs the reply domain's receiving set up in AWS first.
  let replyTo: string | null = venue.email || null;
  if (aboutBooking && process.env.SES_RELAY === "on") {
    const tokens = await ensureReplyTokens(aboutBooking);
    if (tokens) replyTo = params.venueAlertFor ? venueReplyAddress(tokens.venue) : customerReplyAddress(tokens.customer);
  }
  return { kind: "ses", fromName: venue.name, replyTo, bookingId: aboutBooking };
}
