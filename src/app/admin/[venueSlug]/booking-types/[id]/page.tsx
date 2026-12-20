import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ActionForm } from "@/components/action-form";
import { BookingTypeFields } from "../booking-type-fields";
import { getBusinessType } from "@/lib/business/get-business-type";
import { updateBookingType } from "../actions";
import { Card } from "@/components/ui/card";
import { GuestPreview } from "./guest-preview";
import { SpecialDatesList, type UpcomingDate } from "./special-dates-list";

export const dynamic = "force-dynamic";

export default async function EditBookingTypePage({
  params,
}: {
  params: Promise<{ venueSlug: string; id: string }>;
}) {
  const { venueSlug, id } = await params;
  const { venue, session } = await requireAdminVenue(venueSlug);
  const businessType = await getBusinessType(session.companyId);

  const [bookingType, areas, menus, addOns] = await Promise.all([
    prisma.bookingType.findFirst({
      where: { id, venueId: venue.id },
      include: { dateOverrides: true, areaPriorities: true, dayWindows: true, addOns: { select: { addOnId: true } } },
    }),
    prisma.area.findMany({ where: { venueId: venue.id }, orderBy: { priority: "asc" }, select: { id: true, name: true } }),
    prisma.menu.findMany({ where: { venueId: venue.id, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.addOn.findMany({ where: { venueId: venue.id, active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, pricePence: true, perGuest: true } }),
  ]);
  if (!bookingType) notFound();

  // Upcoming special dates and this type's own exceptions (audit S11).
  const today = new Date();
  const todayStr = today.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const from = new Date(`${todayStr}T00:00:00.000Z`);
  const until = new Date(from.getTime() + 90 * 24 * 60 * 60 * 1000);
  const venueDates = await prisma.openingHoursOverride.findMany({
    where: { venueId: venue.id, dateTo: { gte: from }, dateFrom: { lte: until } },
    orderBy: { dateFrom: "asc" },
    select: { dateFrom: true, dateTo: true, canBook: true, startTime: true, endTime: true, note: true },
  });
  const upcoming: UpcomingDate[] = [
    ...venueDates.map((d) => ({ ...d, source: "venue" as const })),
    ...bookingType.dateOverrides
      .filter((o) => o.dateTo >= from && o.dateFrom <= until)
      .map((o) => ({ dateFrom: o.dateFrom, dateTo: o.dateTo, canBook: o.allow, startTime: o.startTime, endTime: o.endTime, note: o.note, source: "type" as const, allow: o.allow })),
  ].sort((a, b) => a.dateFrom.getTime() - b.dateFrom.getTime() || (a.source === "type" ? 1 : -1));

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-semibold tracking-tight text-zinc-900">Edit {bookingType.name}</h2>
      <ActionForm action={updateBookingType} resetOnSuccess={false}>
        <input type="hidden" name="venueId" value={venue.id} />
        <BookingTypeFields businessType={businessType} defaults={bookingType} areas={areas} menus={menus} addOns={addOns} submitLabel="Save changes" />
      </ActionForm>
      <Card className="p-5">
        <GuestPreview venueId={venue.id} bookingTypeId={bookingType.id} today={todayStr} />
      </Card>
      <Card className="p-5">
        <SpecialDatesList items={upcoming} openOnSpecialDates={bookingType.openOnSpecialDates !== false} />
      </Card>
    </div>
  );
}
