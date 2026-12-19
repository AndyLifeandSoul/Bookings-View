import { redirect } from "next/navigation";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";

/** Old address: the marketing list is now Customers, filtered to guests who opted in. */
export default async function MarketingRedirect({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue } = await requireAdminVenue(venueSlug);
  redirect(`/admin/customers?marketing=yes&venueId=${venue.id}`);
}
