import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ActionForm } from "@/components/action-form";
import { BookingTypeFields } from "../booking-type-fields";
import { getBusinessType } from "@/lib/business/get-business-type";
import { createBookingType } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewBookingTypePage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue, session } = await requireAdminVenue(venueSlug);
  const businessType = await getBusinessType(session.companyId);
  const [areas, menus, addOns] = await Promise.all([
    prisma.area.findMany({ where: { venueId: venue.id }, orderBy: { priority: "asc" }, select: { id: true, name: true } }),
    prisma.menu.findMany({ where: { venueId: venue.id, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.addOn.findMany({ where: { venueId: venue.id, active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, pricePence: true, perGuest: true } }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-semibold tracking-tight text-zinc-900">New booking type</h2>
      <ActionForm action={createBookingType}>
        <input type="hidden" name="venueId" value={venue.id} />
        <BookingTypeFields businessType={businessType} areas={areas} menus={menus} addOns={addOns} submitLabel="Create booking type" />
      </ActionForm>
    </div>
  );
}
