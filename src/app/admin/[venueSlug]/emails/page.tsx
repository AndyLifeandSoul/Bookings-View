import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { saveEmailCopy } from "./actions";
import { EMAIL_KINDS } from "./kinds";
import { EmailCopyFields } from "./email-copy-form";
import { SettingsHeader, Block, Field, Toggle, inputClass } from "@/components/settings-ui";
import { updateVenueDetails } from "../details/actions";

export const dynamic = "force-dynamic";

/** Emails and alerts: what your team is told about, and the venue's own words for the emails guests get, each with a live preview. */
export default async function GuestEmailsPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue: ref } = await requireAdminVenue(venueSlug);
  const [venue, rows] = await Promise.all([
    prisma.venue.findUniqueOrThrow({
      where: { id: ref.id },
      select: { id: true, name: true, brandColorHex: true, email: true, notificationEmail: true, notifyOnNewBooking: true, notifyOnEnquiry: true, notifyOnCancellation: true, dailyDigest: true },
    }),
    prisma.emailCopy.findMany({ where: { venueId: ref.id } }),
  ]);
  const byKind = new Map(rows.map((r) => [r.kind, r]));
  const accent = venue.brandColorHex && /^#[0-9a-fA-F]{6}$/.test(venue.brandColorHex) ? venue.brandColorHex : "#0f8c7b";

  return (
    <div className="flex flex-col gap-4">
      <SettingsHeader title="Emails and alerts" intro="What your team is emailed about, and the wording of the emails guests get." help="emails" />

      <ActionForm action={updateVenueDetails} resetOnSuccess={false} className="flex flex-col gap-4">
        <input type="hidden" name="venueId" value={venue.id} />
        <input type="hidden" name="section" value="alerts" />
        <Block title="Alerts to your team" note="Sent for bookings made online. Bookings your staff add in the diary don't send these.">
          <Field label="Send alerts to" note={`Leave blank to use ${venue.email ?? "the venue email"}.`}>
            <input type="email" name="notificationEmail" defaultValue={venue.notificationEmail ?? ""} placeholder={venue.email ?? "manager@yourvenue.co.uk"} className={`${inputClass} max-w-md`} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle name="notifyOnNewBooking" label="New bookings" note="Sent once paid, if the booking takes payment." defaultChecked={venue.notifyOnNewBooking} />
            <Toggle name="notifyOnEnquiry" label="New enquiries" defaultChecked={venue.notifyOnEnquiry} />
            <Toggle name="notifyOnCancellation" label="Cancellations" defaultChecked={venue.notifyOnCancellation} />
            <Toggle name="dailyDigest" label="Morning summary" note="Each morning, a list of the day's bookings." defaultChecked={venue.dailyDigest} />
          </div>
          <div>
            <SubmitButton label="Save alerts" className={buttonStyles("primary", "sm")} />
          </div>
        </Block>
      </ActionForm>

      <div className="mt-4">
        <h3 className="text-sm font-semibold text-zinc-900">Emails to guests</h3>
        <p className="mt-0.5 text-sm text-zinc-500">
          Put these in your own words. Booking details, payment, the manage booking button and calendar link are always included, so you only write the bits around them.
        </p>
      </div>
      {EMAIL_KINDS.map((k) => {
        const row = byKind.get(k.kind);
        return (
          <Card key={k.kind}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900">{k.title}</h3>
                <p className="text-xs text-zinc-500">{k.when}</p>
              </div>
              <Badge variant={row ? "success" : "neutral"}>{row ? "Your wording" : "Standard wording"}</Badge>
            </div>
            <ActionForm action={saveEmailCopy} resetOnSuccess={false} className="flex flex-col gap-4">
              <input type="hidden" name="venueId" value={venue.id} />
              <input type="hidden" name="kind" value={k.kind} />
              <EmailCopyFields
                venueName={venue.name}
                accent={accent}
                heading={k.heading}
                defaults={{ subject: k.subject, intro: k.intro }}
                saved={{ subject: row?.subject ?? "", intro: row?.intro ?? "", footer: row?.footer ?? "" }}
              />
              <div>
                <SubmitButton label={`Save ${k.title.toLowerCase()} email`} className={buttonStyles("primary", "sm")} />
              </div>
            </ActionForm>
          </Card>
        );
      })}
    </div>
  );
}
