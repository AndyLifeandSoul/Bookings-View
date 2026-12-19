import { redirect } from "next/navigation";
import { CheckCircle2, CreditCard, ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { checkConnectionTest } from "@/lib/payments/remote-connect";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SettingsHeader, Block, Field, inputClass as input } from "@/components/settings-ui";
import { paymentConnection } from "@/lib/admin/payment-connection";
import { connectPayments, runPaymentTest, refreshPaymentTest } from "./actions";

export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

/**
 * Payments: connect the venue's own card payment account. The owner pastes
 * their secret key, the guest site checks it and sets up payment updates,
 * then a £1 test (refunded) proves money really arrives. Owners only.
 */
export default async function PaymentsPage({ params, searchParams }: { params: Promise<{ venueSlug: string }>; searchParams: Promise<{ test?: string }> }) {
  const { venueSlug } = await params;
  const { test } = await searchParams;
  const { venue: ref, session } = await requireAdminVenue(venueSlug);
  if (session.role !== "OWNER") redirect(`/admin/settings?venue=${ref.slug}`);

  const venue = await prisma.venue.findUniqueOrThrow({
    where: { id: ref.id },
    select: {
      id: true,
      name: true,
      legalEntityName: true,
      paymentAccount: {
        select: { id: true, code: true, providerEnv: true, connectedAt: true, connectedBy: true, testIntentId: true, testPassedAt: true, venues: { select: { id: true, name: true } } },
      },
    },
  });
  let account = venue.paymentAccount;
  // Back from paying the £1 test: ask straight away whether it went through.
  if (test === "back" && account?.testIntentId && !account.testPassedAt) {
    await checkConnectionTest(account.code);
    account = (await prisma.venue.findUniqueOrThrow({ where: { id: ref.id }, select: { paymentAccount: { select: { id: true, code: true, providerEnv: true, connectedAt: true, connectedBy: true, testIntentId: true, testPassedAt: true, venues: { select: { id: true, name: true } } } } } })).paymentAccount;
  }
  const state = await paymentConnection(venue.id);
  const shared = account?.venues.filter((v) => v.id !== venue.id) ?? [];

  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader title="Payments" intro="Deposits, pre-orders and payment links are paid straight into your own card payment account. Book Me In never holds your money." help="payments" />

      {state.kind === "connected" && account?.connectedAt && (
        <Block title="Your payment account">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CreditCard className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-zinc-900">Dojo account connected</p>
              <p className="text-sm text-zinc-500">
                Connected {when(account.connectedAt)}
                {account.connectedBy ? ` by ${account.connectedBy}` : ""}. Payments go to {venue.legalEntityName ?? "your company"}.
              </p>
            </div>
            <Badge variant={account.providerEnv === "live" ? "success" : "warning"}>{account.providerEnv === "live" ? "Live" : "Test mode"}</Badge>
          </div>
          {account.providerEnv !== "live" && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              This is a test key, so guests can&apos;t really pay yet. Replace it with your live secret key (it starts sk_prod_) when you&apos;re ready.
            </p>
          )}
          {shared.length > 0 && <p className="text-sm text-zinc-500">Also used by {shared.map((v) => v.name).join(", ")}.</p>}

          <div className="border-t border-zinc-100 pt-4">
            {account.testPassedAt ? (
              <p className="flex items-center gap-2 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
                £1 test paid and refunded on {when(account.testPassedAt)}. Payments are working.
              </p>
            ) : account.testIntentId ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-zinc-600">Waiting for the £1 test to go through. It can take a minute.</p>
                <ActionForm action={refreshPaymentTest} resetOnSuccess={false}>
                  <input type="hidden" name="venueId" value={venue.id} />
                  <SubmitButton label="Check again" pendingLabel="Checking..." className={buttonStyles("secondary", "sm")} />
                </ActionForm>
                <ActionForm action={runPaymentTest} resetOnSuccess={false}>
                  <input type="hidden" name="venueId" value={venue.id} />
                  <SubmitButton label="Start a new test" pendingLabel="Opening..." className={buttonStyles("ghost", "sm")} />
                </ActionForm>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-zinc-600">Pay £1 with your own card to prove money reaches your account. It&apos;s refunded straight away.</p>
                <ActionForm action={runPaymentTest} resetOnSuccess={false}>
                  <input type="hidden" name="venueId" value={venue.id} />
                  <SubmitButton label="Run a £1 test" pendingLabel="Opening..." className={buttonStyles("primary", "sm")} />
                </ActionForm>
              </div>
            )}
          </div>
        </Block>
      )}

      {state.kind === "managed" && (
        <Block title="Your payment account">
          <p className="text-sm text-zinc-600">Set up for you by Book Me In and taking payments. You only need the form below if you&apos;re moving to a different account.</p>
        </Block>
      )}

      <Block
        title={state.kind === "none" ? "Connect your Dojo account" : "Replace your key"}
        note={state.kind === "none" ? "Takes two minutes. You'll need to be able to sign in to your Dojo account." : "Only if you've moved account or made a new key. Payments already made aren't affected."}
      >
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-zinc-600">
          <li>
            Sign in to the{" "}
            <a href="https://developer.dojo.tech" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-[var(--accent)] underline">
              Dojo Developer Portal <ExternalLink className="h-3 w-3" />
            </a>{" "}
            with your usual Dojo login. Online payments need to be switched on for your account first (Account activation in the portal).
          </li>
          <li>Click API keys, then Create new key, and give it a name like Book Me In.</li>
          <li>Copy it and paste it below. It starts sk_prod_.</li>
        </ol>
        <ActionForm action={connectPayments} className="flex flex-col gap-4">
          <input type="hidden" name="venueId" value={venue.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Secret key" note="We check it with Dojo and keep it encrypted. Nobody can read it back, including us.">
              <input type="password" name="apiKey" required autoComplete="off" spellCheck={false} placeholder="sk_prod_..." className={`${input} font-mono`} />
            </Field>
            <Field label="Registered company name" note="Exactly as on your payment contract. Guests see it on the payment page and in your terms.">
              <input type="text" name="legalEntityName" required defaultValue={venue.legalEntityName ?? ""} className={input} />
            </Field>
          </div>
          {shared.length > 0 && <p className="text-sm text-amber-800">This account is shared with {shared.map((v) => v.name).join(", ")}, so they change too.</p>}
          <div>
            <SubmitButton label={state.kind === "none" ? "Connect" : "Replace key"} pendingLabel="Checking with Dojo..." className={buttonStyles("primary", "md")} />
          </div>
        </ActionForm>
      </Block>
    </div>
  );
}
