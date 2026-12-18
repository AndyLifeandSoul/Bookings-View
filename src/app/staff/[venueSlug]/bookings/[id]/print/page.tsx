import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { requireStaffVenue } from "@/lib/staff/require-staff-venue";
import { guestFlagsFor } from "@/lib/admin/guest-flags";
import { groupPreOrderItems } from "@/lib/pre-order/group-items";
import { occasionLabel } from "@/lib/bookings/occasions";
import { naturalSortTables } from "@/lib/tables/natural-sort";
import { clock } from "@/lib/time/clock";
import { PrintButton } from "../pre-order/print/print-button";

export const dynamic = "force-dynamic";

/**
 * One booking on one printable page, for the kitchen and the floor: when,
 * how many, which tables, allergies in a box nobody can miss, the pre-order
 * (if there is one), extras, the guest's requests and every staff note in
 * full. A buffet or set menu agreed by email lives in the staff notes, so
 * those are printed whole, one paragraph per part.
 *
 * Guest contact details are left off on purpose: the sheet ends up on a
 * kitchen wall. Bare, high-contrast layout like the run sheet; the staff
 * top bar is hidden when printing (see top-bar.tsx).
 */
export default async function BookingSheetPage({ params }: { params: Promise<{ venueSlug: string; id: string }> }) {
  const { venueSlug, id } = await params;
  const { venue } = await requireStaffVenue(venueSlug);

  const booking = await prisma.booking.findFirst({
    where: { id, venueId: venue.id },
    select: {
      id: true,
      bookingRef: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      customerId: true,
      companyId: true,
      date: true,
      startTime: true,
      endTime: true,
      partySize: true,
      status: true,
      occasion: true,
      dietaryNotes: true,
      notes: true,
      staffNotes: true,
      minSpendPence: true,
      bookingType: { select: { name: true } },
      bookingTables: { select: { table: { select: { label: true, sortOrder: true } } } },
      addOns: { select: { nameSnapshot: true, quantity: true } },
      payments: { select: { status: true, amountInPence: true, refundedAmountInPence: true } },
      preOrder: {
        select: {
          notes: true,
          items: {
            select: {
              quantity: true,
              guestLabel: true,
              notes: true,
              menuItem: {
                select: { name: true, priceInPence: true, dietaryTags: true, category: { select: { id: true, name: true, sortOrder: true } } },
              },
              modifiers: {
                orderBy: { sequence: "asc" },
                select: { sequence: true, groupNameSnapshot: true, optionNameSnapshot: true, priceDeltaPenceSnapshot: true },
              },
            },
          },
        },
      },
    },
  });
  if (!booking) notFound();

  const flags = (await guestFlagsFor([booking])).get(booking.id);
  const allergies = [booking.dietaryNotes, booking.preOrder?.notes, flags?.allergies && flags.allergies !== booking.dietaryNotes ? flags.allergies : null].filter(
    (a): a is string => !!a?.trim(),
  );
  const tables = naturalSortTables(booking.bookingTables.map((bt) => bt.table)).map((t) => t.label);
  const groups = booking.preOrder ? groupPreOrderItems(booking.preOrder.items) : [];
  const itemCount = booking.preOrder?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
  const paid = booking.payments
    .filter((p) => p.status === "CAPTURED" || p.status === "REFUNDED")
    .reduce((s, p) => s + p.amountInPence - p.refundedAmountInPence, 0);
  // Imported and multi-part notes are joined with " / " (see joinNotes), so each part gets its own paragraph.
  const staffNoteParts = (booking.staffNotes ?? "").split(" / ").map((p) => p.trim()).filter(Boolean);
  const printedAt = new Intl.DateTimeFormat("en-GB", { timeZone: venue.timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date());

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 text-black print:max-w-none print:px-0 print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/staff/${venue.slug}/bookings/${booking.id}`} className="text-sm text-zinc-500 hover:text-[var(--accent)]">
          Back to the booking
        </Link>
        <PrintButton />
      </div>

      <header className="border-b-2 border-black pb-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
          {venue.name} booking sheet · printed {printedAt}
        </p>
        <h1 className="mt-1 text-3xl font-bold">{booking.customerName}</h1>
        <p className="mt-1 text-lg font-semibold">
          {formatDate(booking.date)}, {clock(booking.startTime)} to {clock(booking.endTime)} · {booking.partySize} guests
        </p>
        <p className="text-base text-zinc-800">
          {booking.bookingType.name}
          {booking.bookingRef ? ` · ${booking.bookingRef}` : ""}
          {booking.occasion ? ` · ${occasionLabel(booking.occasion)}` : ""}
          {booking.status !== "CONFIRMED" ? ` · ${booking.status.replace("_", " ").toLowerCase()}` : ""}
        </p>
        <p className="mt-1 text-base">
          <strong>Tables:</strong> {tables.length ? tables.join(", ") : "not assigned yet"}
        </p>
      </header>

      {allergies.length > 0 && (
        <section className="mt-4 border-4 border-black p-3 [break-inside:avoid]">
          <h2 className="text-sm font-bold uppercase tracking-wide">Allergies and dietary needs</h2>
          {allergies.map((a, i) => (
            <p key={i} className="mt-1 whitespace-pre-wrap text-lg font-semibold">
              {a}
            </p>
          ))}
        </section>
      )}

      {booking.preOrder && groups.length > 0 && (
        <section className="mt-5">
          <h2 className="border-b border-black pb-1 text-lg font-bold uppercase">Pre-order ({itemCount} items)</h2>
          <div className="mt-2 flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.category?.id ?? "uncategorised"} className="[break-inside:avoid]">
                {group.category && <h3 className="text-base font-bold uppercase">{group.category.name}</h3>}
                <ul className="mt-1 border-t border-black/20">
                  {group.items.map((item, i) => (
                    <li key={i} className="border-b border-black/10 py-1.5 text-base">
                      <span className="font-semibold">
                        {item.quantity} x {item.menuItem.name}
                      </span>
                      {item.guestLabel && <span className="text-zinc-700"> ({item.guestLabel})</span>}
                      {item.modifiers.length > 0 && <span className="block text-sm font-medium">{item.modifiers.map((m) => m.optionNameSnapshot).join(" · ")}</span>}
                      {item.menuItem.dietaryTags.length > 0 && <span className="block text-sm text-zinc-700">{item.menuItem.dietaryTags.join(", ")}</span>}
                      {item.notes && <span className="block text-sm text-zinc-700">Note: {item.notes}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {booking.addOns.length > 0 && (
        <section className="mt-5 [break-inside:avoid]">
          <h2 className="border-b border-black pb-1 text-lg font-bold uppercase">Extras</h2>
          <ul className="mt-1 text-base">
            {booking.addOns.map((a, i) => (
              <li key={i}>
                {a.quantity} x {a.nameSnapshot}
              </li>
            ))}
          </ul>
        </section>
      )}

      {booking.notes?.trim() && (
        <section className="mt-5 [break-inside:avoid]">
          <h2 className="border-b border-black pb-1 text-lg font-bold uppercase">Guest&apos;s requests</h2>
          <p className="mt-1 whitespace-pre-wrap text-base">{booking.notes}</p>
        </section>
      )}

      {staffNoteParts.length > 0 && (
        <section className="mt-5">
          <h2 className="border-b border-black pb-1 text-lg font-bold uppercase">Staff notes</h2>
          {staffNoteParts.map((part, i) => (
            <p key={i} className="mt-2 whitespace-pre-wrap text-base leading-relaxed">
              {part}
            </p>
          ))}
        </section>
      )}

      {(booking.minSpendPence || paid > 0) && (
        <section className="mt-5 [break-inside:avoid]">
          <h2 className="border-b border-black pb-1 text-lg font-bold uppercase">Money</h2>
          <p className="mt-1 text-base">
            {[booking.minSpendPence ? `Minimum spend £${(booking.minSpendPence / 100).toFixed(2)}` : null, paid > 0 ? `Paid through Book Me In £${(paid / 100).toFixed(2)}` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </section>
      )}
    </div>
  );
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
