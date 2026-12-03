import { prisma } from "@/lib/db/client";

/**
 * Unread guest messages plus open enquiries, per venue, for the venue
 * switcher (audit S8): a shared laptop sitting on Rumba Congleton still
 * shows that Arriba has a new enquiry. Two grouped queries, whatever the
 * number of venues.
 */
export async function getAttentionCounts(venueIds: string[]): Promise<Record<string, number>> {
  if (venueIds.length === 0) return {};
  const [enquiries, unread] = await Promise.all([
    prisma.booking.groupBy({ by: ["venueId"], where: { venueId: { in: venueIds }, status: "ENQUIRY" }, _count: { _all: true } }),
    prisma.message.findMany({
      where: { direction: "INBOUND", read: false, booking: { venueId: { in: venueIds } } },
      select: { booking: { select: { venueId: true } } },
      take: 2000,
    }),
  ]);
  const counts: Record<string, number> = {};
  for (const row of enquiries) counts[row.venueId] = (counts[row.venueId] ?? 0) + row._count._all;
  for (const m of unread) counts[m.booking.venueId] = (counts[m.booking.venueId] ?? 0) + 1;
  return counts;
}
