import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getCurrentStaffSession } from "@/lib/auth/session";
import type { StaffSessionClaims } from "@/lib/auth/session";
import { canUseVenue } from "@/lib/staff/venue-access";

export interface StaffVenue {
  id: string;
  slug: string;
  name: string;
  /// IANA zone (Venue.timezone in schema.prisma, e.g. "Europe/London") — for
  /// formatting real timestamp columns (Booking.checkedInAt/checkedOutAt/
  /// createdAt, Message.createdAt) in the venue's own local time. These
  /// pages render server-side, so `.toLocaleTimeString()` with no explicit
  /// timeZone uses the *server's* zone (UTC in production), not the
  /// viewer's browser — silently mislabeling BST times as if they were UTC.
  /// Doesn't apply to the app's many plain "HH:mm" fields (booking
  /// startTime/endTime, opening hours, etc) — those are stored venue-local
  /// with no conversion by design (see Venue.timezone's doc comment) and
  /// are rendered as-is.
  timezone: string;
}

/**
 * Every page under /staff/[venueSlug] calls this. A STAFF session is tied
 * to its own venue (session.venueSlug) plus any extra venues an owner has
 * given it (StaffUserVenue) — asked to view any other venue's diary, it's
 * redirected back to its own rather than shown a 404,
 * since typing another venue's slug in the URL is a plausible accident, not
 * an attack worth being cryptic about. OWNER/MANAGER are venue-independent
 * and can view any active venue's diary.
 */
export async function requireStaffVenue(
  venueSlug: string,
): Promise<{ session: StaffSessionClaims; venue: StaffVenue }> {
  const session = await getCurrentStaffSession();
  if (!session) redirect("/login");
  if (session.needsTwoStep) redirect("/account/security?required=1");

  const venue = await prisma.venue.findUnique({
    where: { slug: venueSlug },
    select: { id: true, slug: true, name: true, active: true, timezone: true },
  });

  // A STAFF login can use its own venue and any extra ones an owner has
  // given it (shared buildings, see StaffUserVenue). Anything else goes
  // back to its own venue.
  if (session.role === "STAFF" && session.venueSlug !== venueSlug && !(venue && (await canUseVenue(session, venue.id)))) {
    redirect(`/staff/${session.venueSlug}`);
  }
  if (!venue || !venue.active) notFound();

  return { session, venue };
}
