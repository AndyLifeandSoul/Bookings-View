import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ImportFlow } from "./import-flow";
import { SettingsHeader } from "@/components/settings-ui";

export const dynamic = "force-dynamic";

export default async function ImportBookingsPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue } = await requireAdminVenue(venueSlug);
  return (
    <div className="flex flex-col gap-4">
      <SettingsHeader
        title="Import bookings"
        intro="Bring your upcoming bookings across from your old booking system. Past and cancelled bookings are left out, importing the same file twice won't duplicate anything, and nobody is emailed until you choose to send confirmations."
        help="import"
      />
      <ImportFlow venueSlug={venue.slug} venueName={venue.name} />
    </div>
  );
}
