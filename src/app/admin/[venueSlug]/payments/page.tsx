import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, CreditCard } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { buttonStyles } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SettingsHeader, Block } from "@/components/settings-ui";
import { paymentConnection } from "@/lib/admin/payment-connection";

export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

/**
 * Payments: how the venue takes card payments. Read-only: Book Me In sets
 * up the payment account (the keys never pass through a venue login), so
 * this page shows the state and asks us to set it up or change it.
 */
export default async function PaymentsPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue: ref, session } = await requireAdminVenue(venueSlug);
  if (session.role !== "OWNER") redirect(`/admin/settings?venue=${ref.slug}`);

  const [venue, state] = await Promise.all([
    prisma.venue.findUniqueOrThrow({
      where: { id: ref.id },
      select: { id: true, name: true, legalEntityName: true, paymentAccount: { select: { connectedAt: true, testPassedAt: true } } },
    }),
    paymentConnection(ref.id),
  ]);
  const ask = (subject: string) => `/support?topic=CHANGE&venue=${ref.slug}&subject=${encodeURIComponent(subject)}`;

  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader title="Payments" intro="Deposits, pre-orders and payment links are paid straight into your own card payment account. Book Me In never holds your money." help="payments" />

      <Block title="Your payment account">
        {state.kind === "none" ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-zinc-600">
              Not set up yet. We connect your Dojo account for you, so your keys are never typed into the app. Send us a request and we&apos;ll be in touch to set it up, usually the same day.
            </p>
            <div>
              <Link href={ask(`Set up card payments for ${venue.name}`)} className={buttonStyles("primary", "sm")}>
                Ask us to set up payments
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CreditCard className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-zinc-900">Card payments are set up</p>
                <p className="text-sm text-zinc-500">
                  Payments go to {venue.legalEntityName ?? "your company"}
                  {venue.paymentAccount?.connectedAt ? `, connected ${when(venue.paymentAccount.connectedAt)}` : ""}.
                </p>
              </div>
              {state.kind === "connected" && <Badge variant={state.live ? "success" : "warning"}>{state.live ? "Live" : "Test mode"}</Badge>}
            </div>
            {venue.paymentAccount?.testPassedAt && (
              <p className="flex items-center gap-2 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
                Test payment went through on {when(venue.paymentAccount.testPassedAt)}.
              </p>
            )}
            <p className="text-sm text-zinc-500">
              Moving to a different payment account, or your company name has changed?{" "}
              <Link href={ask(`Change card payments for ${venue.name}`)} className="font-medium text-[var(--accent)] underline">
                Ask us to change it
              </Link>
              .
            </p>
          </div>
        )}
      </Block>
    </div>
  );
}
