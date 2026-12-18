import { prisma } from "@/lib/db/client";
import type { LiveSession } from "@/lib/auth/session";
import { listActiveVenues, type VenueOption } from "@/lib/venues/list-active-venues";

/**
 * Which venues a login can use.
 *
 * - OWNER: every venue of their own company.
 * - MANAGER: only the venues an owner has given them (StaffUserVenue). A
 *   manager has no venue of their own, so with none given they see nothing.
 * - STAFF: their own venue plus any extra ones an owner has given them
 *   (venues sharing a building and a laptop).
 *
 * Never a venue of another company, whatever is stored: every lookup here
 * also checks the venue's company against the login's (multi-company).
 *
 * Read fresh from the database each time, so a change applies without
 * signing out.
 */

/** Venue ids this login may use. (Typed nullable for older callers; always a list now.) */
export type VenueScope = string[] | null;

export async function staffVenueIds(session: LiveSession): Promise<VenueScope> {
  if (session.role === "OWNER") {
    const rows = await prisma.venue.findMany({ where: { companyId: session.companyId }, select: { id: true } });
    return rows.map((v) => v.id);
  }
  const extra = await prisma.staffUserVenue.findMany({
    where: { staffUserId: session.staffUserId, venue: { companyId: session.companyId } },
    select: { venueId: true },
  });
  return [...new Set([...(session.venueId ? [session.venueId] : []), ...extra.map((e) => e.venueId)])];
}

export async function canUseVenue(session: LiveSession, venueId: string): Promise<boolean> {
  const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { companyId: true } });
  if (!venue || venue.companyId !== session.companyId) return false;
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
export async function activeVenuesFor(session: LiveSession): Promise<VenueOption[]> {
  if (session.role === "OWNER") return listActiveVenues(session.companyId);
  const ids = (await staffVenueIds(session)) ?? [];
  if (ids.length === 0) return [];
  return prisma.venue.findMany({ where: { id: { in: ids }, active: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } });
}

/** The venues to offer in the staff top-bar switcher (none when there's only one). */
export async function venuesForSession(session: LiveSession): Promise<VenueOption[]> {
  const venues = await activeVenuesFor(session);
  if (session.role === "OWNER") return venues;
  return venues.length <= 1 ? [] : venues;
}
