import { prisma } from "@/lib/db/client";
import { replyAddressFor, sesConfigured } from "./ses";

/**
 * Which email account a venue's email goes out through.
 *
 * - "own": the Microsoft 365 set up in this app's settings, which is Life &
 *   Soul's. Only ever for Life & Soul's venues (and BookMeIn's own alerts).
 * - "ses": BookMeIn's own email (Amazon SES) for every other company, from
 *   bookings@bookmein.now under the venue's name, with replies routed back
 *   through BookMeIn when the email is about a booking (see ses.ts).
 * - "none": nothing set up for this venue yet, so nothing is sent.
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */
export type MailRoute = { kind: "own" } | { kind: "ses"; fromName: string; replyTo: string | null } | { kind: "none" };

const OWN_MAIL_COMPANY_ID = process.env.GRAPH_COMPANY_ID || "co_lifeandsoul";

export async function mailRoute(mailbox: string, bookingId?: string): Promise<MailRoute> {
  const venueSelect = { companyId: true, name: true, email: true } as const;
  const venue = bookingId
    ? (await prisma.booking.findUnique({ where: { id: bookingId }, select: { venue: { select: venueSelect } } }))?.venue
    : mailbox.trim()
      ? await prisma.venue.findFirst({ where: { email: { equals: mailbox.trim(), mode: "insensitive" } }, select: venueSelect })
      : null;

  // Not a venue's mailbox at all: BookMeIn's own alert address, which lives
  // on the Microsoft 365 as before.
  if (!venue) return mailbox.trim() ? { kind: "own" } : { kind: "none" };
  if (venue.companyId === OWN_MAIL_COMPANY_ID) return venue.email || mailbox.trim() ? { kind: "own" } : { kind: "none" };
  if (!sesConfigured()) return { kind: "none" };
  return { kind: "ses", fromName: venue.name, replyTo: (bookingId && replyAddressFor(bookingId)) || venue.email || null };
}
