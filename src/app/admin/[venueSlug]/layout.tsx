import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { activeVenuesFor } from "@/lib/staff/venue-access";
import { SettingsShell } from "@/components/settings-shell";
import { RememberSettingsVenue } from "@/components/remember-settings-venue";

export const dynamic = "force-dynamic";

/**
 * Every venue settings page: the settings frame (breadcrumb, venue
 * switcher, grouped list down the left). Which page is which comes from
 * lib/admin/settings-map.ts.
 */
export default async function AdminVenueLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await params;
  const { venue, session } = await requireAdminVenue(venueSlug);
  const venues = await activeVenuesFor(session);
  return (
    <SettingsShell slug={venue.slug} role={session.role} crumb={venue.name} venues={venues}>
      <RememberSettingsVenue slug={venue.slug} />
      {children}
    </SettingsShell>
  );
}
