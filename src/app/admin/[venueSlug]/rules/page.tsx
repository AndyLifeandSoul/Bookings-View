import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { SettingsHeader, Block, Field, SaveBar, inputClass as input } from "@/components/settings-ui";
import { updateVenueDetails } from "../details/actions";

export const dynamic = "force-dynamic";

/** Booking rules: the venue-wide rules every booking type follows. Rules for one booking type live on that type. */
export default async function BookingRulesPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue: ref } = await requireAdminVenue(venueSlug);
  const venue = await prisma.venue.findUniqueOrThrow({
    where: { id: ref.id },
    select: { id: true, bookingCode: true, maxArrivalsPer30Min: true, maxCoversPer30Min: true, refundCutoffHours: true, onlineBookingLive: true, launchedAt: true, phone: true, slug: true },
  });

  return (
    <div>
      <SettingsHeader
        title="Booking rules"
        intro="Rules for the whole venue. Anything for one kind of booking, like party sizes or deposits, is set on that booking type."
        help="booking-rules"
      />
      <ActionForm action={updateVenueDetails} resetOnSuccess={false} className="flex flex-col gap-5">
        <input type="hidden" name="venueId" value={venue.id} />
        <input type="hidden" name="section" value="rules" />

        <Block title="Online booking">
          {venue.launchedAt ? (
            <label
              className={`flex items-start gap-3 rounded-xl border p-4 ${venue.onlineBookingLive ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/60"}`}
            >
              <input type="checkbox" name="onlineBookingLive" defaultChecked={venue.onlineBookingLive} className="mt-0.5 h-4 w-4 rounded border-zinc-300" />
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-zinc-900">Take bookings online</span>
                <span className="text-sm text-zinc-600">
                  Untick to pause your booking page, for a refit or a closure. Guests see your {venue.phone ? "phone number and " : ""}email instead, and staff can still add bookings in the diary.
                </span>
              </span>
            </label>
          ) : (
            <>
              <input type="hidden" name="onlineBookingLive" value={venue.onlineBookingLive ? "on" : ""} />
              <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-600">
                Not taking online bookings yet. When the checklist on{" "}
                <Link href={`/admin/settings?venue=${venue.slug}`} className="font-medium text-[var(--accent)] underline">
                  Settings
                </Link>{" "}
                is done, ask us to go live: we check everything over and switch your booking page on.
              </p>
            </>
          )}
        </Block>

        <Block title="Cancellations">
          <Field label="Free cancellation up to" note="Guests who cancel before this get their deposit back automatically. After it, the deposit is kept.">
            <span className="flex items-center gap-2">
              <input type="number" name="refundCutoffHours" min={0} max={720} required defaultValue={venue.refundCutoffHours} className={`${input} w-24`} />
              <span className="text-sm text-zinc-500">hours before the booking</span>
            </span>
          </Field>
        </Block>

        <Block title="Busy times" note="Stops too many people arriving at once. Counts every booking type together, in any 30 minutes. Leave blank for no limit.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Most bookings arriving together">
              <input type="number" name="maxArrivalsPer30Min" min={1} defaultValue={venue.maxArrivalsPer30Min ?? ""} placeholder="No limit" className={`${input} w-28`} />
            </Field>
            <Field label="Most guests arriving together">
              <input type="number" name="maxCoversPer30Min" min={1} defaultValue={venue.maxCoversPer30Min ?? ""} placeholder="No limit" className={`${input} w-28`} />
            </Field>
          </div>
        </Block>

        <Block title="Booking references">
          <Field label="Reference start" note={`2 to 8 letters or numbers. Bookings are numbered like ${venue.bookingCode ?? "ABC"}-1042.`}>
            <input type="text" name="bookingCode" defaultValue={venue.bookingCode ?? ""} placeholder="ABC" className={`${input} w-32 uppercase`} />
          </Field>
        </Block>

        <SaveBar>
          <SubmitButton label="Save booking rules" pendingLabel="Saving..." className={buttonStyles("primary", "md")} />
        </SaveBar>
      </ActionForm>
    </div>
  );
}
