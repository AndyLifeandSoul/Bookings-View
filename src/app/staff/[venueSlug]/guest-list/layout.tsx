import { requireStaffVenue } from "@/lib/staff/require-staff-venue";
import { requireFeature } from "@/lib/business/require-feature";

/** Only for businesses that use a door guest list; anyone else goes to the diary. */
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { session } = await requireStaffVenue(venueSlug);
  await requireFeature(session.companyId, "guestList", `/staff/${venueSlug}/diary`);
  return children;
}
