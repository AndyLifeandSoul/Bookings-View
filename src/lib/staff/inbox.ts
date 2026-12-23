import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma";

/**
 * The Messages tab: every booking a guest has written about lately, newest
 * reply first. Unread ones are flagged; read ones stay in the list, so a
 * reply doesn't vanish just because someone opened the booking.
 */
export interface InboxRow {
  bookingId: string;
  venueSlug: string;
  venueName: string;
  customerName: string;
  typeName: string;
  date: Date;
  startTime: string;
  isEnquiry: boolean;
  unread: number;
  lastGuestAt: Date;
  lastGuestText: string;
  /** We've written since their last message. */
  replied: boolean;
}

/** How far back the inbox reaches. Older conversations are still on the booking. */
export const INBOX_DAYS = 60;

export async function loadInbox(bookingWhere: Prisma.BookingWhereInput, limit = 150): Promise<InboxRow[]> {
  const since = new Date(Date.now() - INBOX_DAYS * 86_400_000);
  const bookings = await prisma.booking.findMany({
    where: { ...bookingWhere, messages: { some: { direction: "INBOUND", createdAt: { gte: since } } } },
    select: {
      id: true,
      customerName: true,
      date: true,
      startTime: true,
      status: true,
      venue: { select: { slug: true, name: true } },
      bookingType: { select: { name: true } },
      messages: { where: { direction: "INBOUND" }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true, body: true } },
      _count: { select: { messages: { where: { direction: "INBOUND", read: false } } } },
    },
    orderBy: { updatedAt: "desc" },
    take: limit * 2,
  });
  if (bookings.length === 0) return [];

  // Our latest message on each, to show "Replied" once someone has answered.
  const lastOut = await prisma.message.findMany({
    where: { bookingId: { in: bookings.map((b) => b.id) }, direction: "OUTBOUND" },
    orderBy: { createdAt: "desc" },
    distinct: ["bookingId"],
    select: { bookingId: true, createdAt: true },
  });
  const outAt = new Map(lastOut.map((m) => [m.bookingId, m.createdAt]));

  return bookings
    .filter((b) => b.messages[0])
    .map((b) => {
      const last = b.messages[0];
      const ours = outAt.get(b.id);
      return {
        bookingId: b.id,
        venueSlug: b.venue.slug,
        venueName: b.venue.name,
        customerName: b.customerName,
        typeName: b.bookingType.name,
        date: b.date,
        startTime: b.startTime,
        isEnquiry: b.status === "ENQUIRY",
        unread: b._count.messages,
        lastGuestAt: last.createdAt,
        lastGuestText: last.body,
        replied: !!ours && ours > last.createdAt,
      };
    })
    .sort((a, b) => (a.unread > 0) !== (b.unread > 0) ? (a.unread > 0 ? -1 : 1) : b.lastGuestAt.getTime() - a.lastGuestAt.getTime())
    .slice(0, limit);
}
