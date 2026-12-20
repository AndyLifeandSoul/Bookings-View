import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { getBusinessInfo } from "@/lib/business/get-business-type";
import { venueReadiness } from "@/lib/admin/readiness";
import { getCustomerAppUrl } from "@/lib/pre-order/links";
import { CopyLinkButton } from "@/components/copy-link-button";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SettingsHeader, Block, Field, SaveBar, formGrid, inputClass as input } from "@/components/settings-ui";
import { updateVenueDetails } from "../details/actions";

export const dynamic = "force-dynamic";

const SOURCES = [
  { key: "instagram", label: "Instagram bio" },
  { key: "facebook", label: "Facebook page" },
  { key: "google", label: "Google Business profile" },
  { key: "email", label: "Your email newsletter" },
  { key: "qr", label: "QR codes on tables and posters" },
] as const;

function LinkRow({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
      <span className="w-48 shrink-0 text-sm text-zinc-700">{label}</span>
      <code className="min-w-0 flex-1 truncate text-xs text-zinc-500">{url}</code>
      <CopyLinkButton url={url} />
    </div>
  );
}

/**
 * Booking page and website: getting bookings in. The booking page's links
 * (tagged by where they're shared), the code for the venue's own website,
 * and the venue's analytics IDs.
 */
export default async function BookingPageSettings({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue: ref, session } = await requireAdminVenue(venueSlug);
  const business = await getBusinessInfo(session.companyId);
  const sources = SOURCES.map((s) => (s.key === "qr" && !business.features.tables ? { ...s, label: "QR codes on posters and flyers" } : s));
  const [{ live }, venue, types] = await Promise.all([
    venueReadiness(ref.id),
    prisma.venue.findUniqueOrThrow({ where: { id: ref.id }, select: { id: true, slug: true, ga4MeasurementId: true, metaPixelId: true } }),
    prisma.bookingType.findMany({ where: { venueId: ref.id, active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true, slug: true } }),
  ]);
  const base = getCustomerAppUrl();
  const page = `${base}/book/${venue.slug}`;
  const inline = `<script src="${base}/widget.js" data-venue="${venue.slug}"></script>`;
  const button = `<script src="${base}/widget.js" data-venue="${venue.slug}" data-mode="button" data-label="${business.words.bookButton}"></script>`;

  return (
    <div className="flex flex-col gap-6">
      <SettingsHeader title="Booking page and website" intro="Share your booking page, put booking on your own website, and see where bookings come from." help="booking-page">
        <Badge variant={live ? "success" : "warning"}>{live ? "Taking bookings" : "Paused"}</Badge>
        <a href={page} target="_blank" rel="noreferrer" className={buttonStyles("secondary", "sm")}>
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.25} />
          Open booking page
        </a>
      </SettingsHeader>

      {!live && (
        <Card className="border-amber-200 bg-amber-50/60">
          <p className="text-sm text-amber-900">
            Your booking page isn&apos;t taking bookings yet. See the checklist on{" "}
            <Link href={`/admin/settings?venue=${venue.slug}`} className="font-semibold underline">
              Settings
            </Link>
            .
          </p>
        </Card>
      )}

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-zinc-900">Links to share</h3>
        <p className="text-sm text-zinc-500">Each link is tagged, so Reports shows how many bookings came from each place.</p>
        <Card padded={false} className="divide-y divide-zinc-100">
          <LinkRow label="Booking page" url={page} />
          {sources.map((s) => (
            <LinkRow key={s.key} label={s.label} url={`${page}?source=${s.key}`} />
          ))}
        </Card>
        {types.length > 1 && (
          <>
            <p className="mt-2 text-sm text-zinc-500">Straight to one booking type, for a brunch post or a Christmas campaign:</p>
            <Card padded={false} className="divide-y divide-zinc-100">
              {types.map((t) => (
                <LinkRow key={t.slug} label={t.name} url={`${page}?type=${t.slug}`} />
              ))}
            </Card>
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-zinc-900">On your website</h3>
        <p className="text-sm text-zinc-500">Paste one of these where you want booking to appear. Your web designer will know what to do with it.</p>
        <Card className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800">Booking form in the page</span>
              <CopyLinkButton url={inline} label="Copy code" />
            </div>
            <code className="block overflow-x-auto whitespace-pre rounded-md bg-zinc-900 px-3 py-2 text-xs text-zinc-100">{inline}</code>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800">A &quot;{business.words.bookButton}&quot; button that opens it</span>
              <CopyLinkButton url={button} label="Copy code" />
            </div>
            <code className="block overflow-x-auto whitespace-pre rounded-md bg-zinc-900 px-3 py-2 text-xs text-zinc-100">{button}</code>
          </div>
          <p className="text-xs text-zinc-500">
            Add <code>data-type=&quot;your-booking-type&quot;</code> to open on one booking type, or change <code>data-label</code> for the button text. Payments always open on your payment provider&apos;s secure page.
          </p>
        </Card>
      </section>

      <ActionForm action={updateVenueDetails} resetOnSuccess={false} className={formGrid}>
        <input type="hidden" name="venueId" value={venue.id} />
        <input type="hidden" name="section" value="tracking" />
        <Block wide title="Analytics" note="Optional. Your booking page reports visits and completed bookings to your own accounts.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Google Analytics 4 ID" note="Looks like G-XXXXXXX.">
              <input type="text" name="ga4MeasurementId" defaultValue={venue.ga4MeasurementId ?? ""} placeholder="G-XXXXXXXXXX" className={`${input} font-mono uppercase`} />
            </Field>
            <Field label="Meta pixel ID" note="Numbers only.">
              <input type="text" name="metaPixelId" inputMode="numeric" defaultValue={venue.metaPixelId ?? ""} placeholder="123456789012345" className={`${input} font-mono`} />
            </Field>
          </div>
        </Block>
        <SaveBar>
          <SubmitButton label="Save analytics" pendingLabel="Saving..." className={buttonStyles("primary", "md")} />
        </SaveBar>
      </ActionForm>
    </div>
  );
}
