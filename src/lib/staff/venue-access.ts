import { prisma } from "@/lib/db/client";
import type { StaffSessionClaims } from "@/lib/auth/session";
import { listActiveVenues, type VenueOption } from "@/lib/venues/list-active-venues";

/**
 * Which venues a session can use. OWNER/MANAGER: every venue. STAFF: its own
 * venue plus any extra ones an owner has given it (StaffUserVenue), read
 * fresh from the database each time so a change applies without signing out.
 */
export async function staffVenueIds(session: StaffSessionClaims): Promise<string[] | null> {
  if (session.role !== "STAFF") return null;
  const extra = await prisma.staffUserVenue.findMany({ where: { staffUserId: session.staffUserId }, select: { venueId: true } });
  return [...new Set([...(session.venueId ? [session.venueId] : []), ...extra.map((e) => e.venueId)])];
}

export async function canUseVenue(session: StaffSessionClaims, venueId: string): Promise<boolean> {
  if (session.role !== "STAFF") return true;
  if (session.venueId === venueId) return true;
  const row = await prisma.staffUserVenue.findUnique({
    where: { staffUserId_venueId: { staffUserId: session.staffUserId, venueId } },
    select: { venueId: true },
  });
  return !!row;
}

/** The venues to offer in the top-bar switcher for this session. */
export async function venuesForSession(session: StaffSessionClaims): Promise<VenueOption[]> {
  const ids = await staffVenueIds(session);
  if (ids == null) return listActiveVenues();
  if (ids.length <= 1) return [];
  return prisma.venue.findMany({ where: { id: { in: ids }, active: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } });
}
