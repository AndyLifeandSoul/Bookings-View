import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "./require-admin-session";
import { activeVenuesFor, canUseVenue, staffVenueIds, type VenueScope } from "@/lib/staff/venue-access";
import type { VenueOption } from "@/lib/venues/list-active-venues";
import type { StaffSessionClaims } from "@/lib/auth/session";

export interface AdminVenue {
  id: string;
  slug: string;
  name: string;
}

/**
 * Every page under /admin/[venueSlug] calls this instead of
 * requireAdminSession() directly. "Which venue is being administered right
 * now" comes from the URL's venueSlug segment, never from the session, so
 * the venue switcher is a plain link and two tabs can administer two venues
 * at once. Owners can open every venue; a manager only the venues an owner
 * has given them (see lib/staff/venue-access.ts). Any other venue is a 404,
 * the same as one that doesn't exist.
 */
export async function requireAdminVenue(
  venueSlug: string,
): Promise<{ session: StaffSessionClaims; venue: AdminVenue }> {
  const session = await requireAdminSession();
  const venue = await prisma.venue.findUnique({
    where: { slug: venueSlug },
    select: { id: true, slug: true, name: true, active: true },
  });
  if (!venue || !venue.active) notFound();
  if (!(await canUseVenue(session, venue.id))) notFound();
  return { session, venue };
}

/**
 * For admin server actions, which take the venue from a hidden form field
 * or an argument: the venue, but only when the signed-in admin may use it
 * (null otherwise, the same as a venue that doesn't exist). A server action
 * can be called directly with any venueId, so every admin action that acts
 * on a venue looks it up through this.
 */
export async function adminVenueById(venueId: string): Promise<{ id: string; slug: string } | null> {
  const session = await requireAdminSession();
  if (!venueId || !(await canUseVenue(session, venueId))) return null;
  return prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, slug: true } });
}

/**
 * For cross-venue admin pages (Home, Bookings, Reports, Customers and so
 * on): the session and the venues it can use, null meaning every venue
 * (owners). Pass `scope` to the data helpers, which only return rows from
 * those venues.
 */
export async function requireAdminScope(): Promise<{ session: StaffSessionClaims; scope: VenueScope; venues: VenueOption[] }> {
  const session = await requireAdminSession();
  const [scope, venues] = await Promise.all([staffVenueIds(session), activeVenuesFor(session)]);
  return { session, scope, venues };
}
