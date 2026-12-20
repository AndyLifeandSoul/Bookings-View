import { ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { getCustomerAppUrl } from "@/lib/pre-order/links";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { SettingsHeader, Block, Field, SaveBar, formGrid, inputClass as input } from "@/components/settings-ui";
import { updateVenueDetails } from "./actions";
import { VenueLookFields } from "./venue-look-fields";

export const dynamic = "force-dynamic";

/**
 * Venue profile: who the venue is to guests. Name and contact details, how
 * the booking page and emails look, and the review link in thank-you emails.
 */
export default async function VenueProfilePage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue: venueRef } = await requireAdminVenue(venueSlug);

  const venue = await prisma.venue.findUniqueOrThrow({
    where: { id: venueRef.id },
    select: {
      id: true,
      slug: true,
      name: true,
      tagline: true,
      address: true,
      phone: true,
      email: true,
      logoUrl: true,
      logoImageType: true,
      headerImageType: true,
      headerPosX: true,
      headerPosY: true,
      headerZoom: true,
      headerDim: true,
      brandColorHex: true,
      googleReviewUrl: true,
      updatedAt: true,
    },
  });
  const v = venue.updatedAt.getTime();
  const logoSrc = venue.logoImageType ? `/api/venue-logo/${venue.slug}?v=${v}` : venue.logoUrl;
  const headerSrc = venue.headerImageType ? `/api/venue-header/${venue.slug}?v=${v}` : null;
  const bookingPage = `${getCustomerAppUrl()}/book/${venue.slug}`;

  return (
    <div>
      <SettingsHeader title="Venue profile" intro="How guests see your venue: your contact details, and how your booking page and emails look." help="venue-profile">
        <a href={bookingPage} target="_blank" rel="noreferrer" className={buttonStyles("secondary", "sm")}>
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.25} />
          View booking page
        </a>
      </SettingsHeader>

      <ActionForm action={updateVenueDetails} resetOnSuccess={false} className={formGrid} encType="multipart/form-data">
        <input type="hidden" name="venueId" value={venue.id} />
        <input type="hidden" name="section" value="profile" />

        <Block title="Contact details" note="Shown on your booking page and in every guest email.">
          <Field label="Venue name">
            <input type="text" name="name" required defaultValue={venue.name} className={input} />
          </Field>
          <Field label="Address">
            <textarea name="address" rows={2} defaultValue={venue.address ?? ""} className={input} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" note="Leave blank if guests can't call you.">
              <input type="tel" name="phone" defaultValue={venue.phone ?? ""} className={input} />
            </Field>
            <Field label="Email" note="Guest replies come here.">
              <input type="email" name="email" defaultValue={venue.email ?? ""} placeholder="bookings@yourvenue.co.uk" className={input} />
            </Field>
          </div>
        </Block>

        <Block title="Reviews">
          <Field label="Google review link" note="The thank-you email sent the day after a visit asks guests to review you here.">
            <input type="url" name="googleReviewUrl" defaultValue={venue.googleReviewUrl ?? ""} placeholder="https://g.page/r/..." className={input} />
          </Field>
        </Block>

        <Block wide title="Look and feel" note="Your logo, colour and photo on the booking page and in emails.">
          <VenueLookFields
            venueName={venue.name}
            tagline={venue.tagline ?? ""}
            brandColorHex={venue.brandColorHex}
            logoSrc={logoSrc ?? null}
            headerSrc={headerSrc}
            framing={{ headerPosX: venue.headerPosX, headerPosY: venue.headerPosY, headerZoom: venue.headerZoom, headerDim: venue.headerDim }}
          />
        </Block>

        <SaveBar>
          <SubmitButton label="Save profile" pendingLabel="Saving..." className={buttonStyles("primary", "md")} />
        </SaveBar>
      </ActionForm>
    </div>
  );
}
