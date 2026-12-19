"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { adminVenueById } from "@/lib/admin/require-admin-venue";
import { accountCodeFor } from "@/lib/venues/new-venue";
import { connectPaymentAccount, startConnectionTest, checkConnectionTest } from "@/lib/payments/remote-connect";
import { staffAppUrl } from "@/lib/app-url";
import type { ActionResult } from "@/components/action-form";

async function ownerVenue(formData: FormData) {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") return { error: "Only an owner can change payments." } as const;
  const venue = await adminVenueById(String(formData.get("venueId") ?? ""));
  if (!venue) return { error: "Unknown venue." } as const;
  const full = await prisma.venue.findUniqueOrThrow({ where: { id: venue.id }, select: { id: true, slug: true, name: true, paymentAccount: { select: { id: true, code: true } } } });
  return { session, venue: full } as const;
}

/** A code no other account has: the venue's own, with a short suffix if it's taken. */
async function freeAccountCode(slug: string): Promise<string> {
  const base = accountCodeFor(slug).slice(0, 34);
  for (let i = 0; i < 20; i++) {
    const code = i === 0 ? base : `${base}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    if (!(await prisma.paymentAccount.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  throw new Error("Couldn't find a free payment account code.");
}

/**
 * Connect the venue's card payment account: the owner pastes their secret
 * key, the guest site checks it, sets up payment updates and keeps it
 * encrypted. A venue without an account gets one of its own first.
 */
export async function connectPayments(formData: FormData): Promise<ActionResult> {
  const r = await ownerVenue(formData);
  if ("error" in r) return { error: r.error };
  const { session, venue } = r;
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  if (!apiKey) return { error: "Paste your secret key first." };
  const legalEntityName = String(formData.get("legalEntityName") ?? "").trim().slice(0, 120);
  if (!legalEntityName) return { error: "Add your registered company name, exactly as on your payment contract." };

  let account = venue.paymentAccount;
  if (!account) {
    const code = await freeAccountCode(venue.slug);
    account = await prisma.paymentAccount.create({ data: { code, name: venue.name, companyId: session.companyId }, select: { id: true, code: true } });
    await prisma.venue.update({ where: { id: venue.id }, data: { paymentAccountId: account.id } });
  }

  const res = await connectPaymentAccount(account.code, apiKey, session.name);
  if (!res.ok) return { error: res.error };
  await prisma.venue.update({ where: { id: venue.id }, data: { legalEntityName } });
  revalidatePath(`/admin/${venue.slug}/payments`);
  revalidatePath("/admin/settings");
}

/** Opens a £1 payment for the owner to pay with their own card. It's refunded once it goes through. */
export async function runPaymentTest(formData: FormData): Promise<ActionResult> {
  const r = await ownerVenue(formData);
  if ("error" in r) return { error: r.error };
  const { venue } = r;
  if (!venue.paymentAccount) return { error: "Connect your payment account first." };
  const res = await startConnectionTest(venue.paymentAccount.code, `${staffAppUrl()}/admin/${venue.slug}/payments?test=back`);
  if (!res.ok) return { error: res.error };
  if (!res.data.checkoutUrl) return { error: "The payment service didn't return a payment page. Try again." };
  redirect(res.data.checkoutUrl);
}

/** Asks whether the £1 test has gone through, for the page's "Check again" button. */
export async function refreshPaymentTest(formData: FormData): Promise<ActionResult> {
  const r = await ownerVenue(formData);
  if ("error" in r) return { error: r.error };
  if (r.venue.paymentAccount) await checkConnectionTest(r.venue.paymentAccount.code);
  revalidatePath(`/admin/${r.venue.slug}/payments`);
}
