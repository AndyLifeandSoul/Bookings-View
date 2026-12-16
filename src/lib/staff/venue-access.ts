import { prisma } from "@/lib/db/client";
import type { StaffSessionClaims } from "@/lib/auth/session";
import { listActiveVenues, type VenueOption } from "@/lib/venues/list-active-venues";

/**
 * Which venues a login can use.
 *
 * - OWNER: every venue.
 * - MANAGER: only the venues an owner has given them (StaffUserVenue). A
 *   manager has no venue of their own, so with none given they see nothing.
 * - STAFF: their own venue plus any extra ones an owner has given them
 *   (venues sharing a building and a laptop).
 *
 * Read fresh from the database each time, so a change applies without
 * signing out.
 */

/** Venue ids this login may use, or null for every venue (owners). */
export type VenueScope = string[] | null;

export async function staffVenueIds(session: StaffSessionClaims): Promise<VenueScope> {
  if (session.role === "OWNER") return null;
  const extra = await prisma.staffUserVenue.findMany({ where: { staffUserId: session.staffUserId }, select: { venueId: true } });
  return [...new Set([...(session.venueId ? [session.venueId] : []), ...extra.map((e) => e.venueId)])];
}

export async function canUseVenue(session: StaffSessionClaims, venueId: string): Promise<boolean> {
  if (session.role === "OWNER") return true;
  if (session.venueId === venueId) return true;
  const row = await prisma.staffUserVenue.findUnique({
    where: { staffUserId_venueId: { staffUserId: session.staffUserId, venueId } },
    select: { venueId: true },
  });
  return !!row;
}

/**
 * A Prisma `where` piece limiting rows to the login's venues, and to one
 * venue when `venueId` is given. A venue outside the login's scope matches
 * nothing rather than being ignored.
 */
export function venueWhere(scope: VenueScope, venueId?: string | null): { venueId?: string | { in: string[] } } {
  if (venueId) return !scope || scope.includes(venueId) ? { venueId } : { venueId: { in: [] } };
  return scope ? { venueId: { in: scope } } : {};
}

/** Every active venue this login may use, alphabetical, for admin pickers and lists. */
export async function activeVenuesFor(session: StaffSessionClaims): Promise<VenueOption[]> {
  const ids = await staffVenueIds(session);
  if (ids == null) return listActiveVenues();
  if (ids.length === 0) return [];
  return prisma.venue.findMany({ where: { id: { in: ids }, active: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } });
}

/** The venues to offer in the staff top-bar switcher (none when there's only one). */
export async function venuesForSession(session: StaffSessionClaims): Promise<VenueOption[]> {
  const venues = await activeVenuesFor(session);
  if (session.role === "OWNER") return venues;
  return venues.length <= 1 ? [] : venues;
}
