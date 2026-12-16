import { prisma } from "@/lib/db/client";
import { venueWhere, type VenueScope } from "@/lib/staff/venue-access";

/** Count of unread inbound messages for this venue's bookings, drives the Messages tab badge. See Message.read's doc comment for why only INBOUND matters here. */
export async function getUnreadMessageCount(venueId: string): Promise<number> {
  return prisma.message.count({
    where: { direction: "INBOUND", read: false, booking: { venueId } },
  });
}


/** Count of unread inbound messages across every venue the login can use (null scope: every venue), for the admin Messages tab badge. */
export async function getUnreadMessageCountAllVenues(scope: VenueScope): Promise<number> {
  return prisma.message.count({
    where: { direction: "INBOUND", read: false, ...(scope ? { booking: venueWhere(scope) } : {}) },
  });
}
