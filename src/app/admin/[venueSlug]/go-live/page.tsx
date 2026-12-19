import { redirect } from "next/navigation";

/** Old address: the checklist now lives on the Settings home, and the links on Booking page and website. */
export default async function GoLiveRedirect({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  redirect(`/admin/settings?venue=${venueSlug}`);
}
