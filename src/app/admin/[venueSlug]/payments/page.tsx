import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { SettingsHeader, Block, Field, SaveBar, inputClass as input } from "@/components/settings-ui";
import { updateVenueDetails } from "../details/actions";

export const dynamic = "force-dynamic";

/** Payments: the card payment account deposits and pre-orders are paid into. Owners only. */
export default async function PaymentsPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue: ref, session } = await requireAdminVenue(venueSlug);
  if (session.role !== "OWNER") redirect(`/admin/settings?venue=${ref.slug}`);

  const [venue, accounts] = await Promise.all([
    prisma.venue.findUniqueOrThrow({ where: { id: ref.id }, select: { id: true, legalEntityName: true, paymentAccountId: true } }),
    prisma.paymentAccount.findMany({ where: { companyId: session.companyId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <div>
      <SettingsHeader title="Payments" intro="Where deposits, pre-orders and payment links are paid. Money goes straight to your own card payment account." help="payments" />
      <ActionForm action={updateVenueDetails} resetOnSuccess={false} className="flex flex-col gap-5">
        <input type="hidden" name="venueId" value={venue.id} />
        <input type="hidden" name="section" value="payments" />
        <Block title="Card payments">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Registered company name" note="Exactly as on your card payment contract. Guests see it on the payment page and in your terms.">
              <input type="text" name="legalEntityName" defaultValue={venue.legalEntityName ?? ""} className={input} />
            </Field>
            <Field label="Payment account">
              <select name="paymentAccountId" defaultValue={venue.paymentAccountId ?? ""} className={input}>
                <option value="">None, this venue takes no payments</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Block>
        <SaveBar>
          <SubmitButton label="Save payments" pendingLabel="Saving..." className={buttonStyles("primary", "md")} />
        </SaveBar>
      </ActionForm>
    </div>
  );
}
