import { redirect } from "next/navigation";

/**
 * The old kitchen print for a pre-order. The booking sheet (../../print)
 * now prints the pre-order along with everything else the kitchen needs,
 * so this address just sends people there.
 */
export default async function PreOrderPrintPage({ params }: { params: Promise<{ venueSlug: string; id: string }> }) {
  const { venueSlug, id } = await params;
  redirect(`/staff/${venueSlug}/bookings/${id}/print`);
}
