import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { requireFeature } from "@/lib/business/require-feature";

/** Only for businesses that use pre-order menus; anyone else goes back to Settings. */
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { session } = await requireAdminVenue(venueSlug);
  await requireFeature(session.companyId, "preOrders", `/admin/settings?venue=${venueSlug}`);
  return children;
}
