"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { hqLog } from "@/lib/hq/log";
import { accountCodeFor } from "@/lib/venues/new-venue";
import { connectPaymentAccount, startConnectionTest, checkConnectionTest } from "@/lib/payments/remote-connect";
import { staffAppUrl } from "@/lib/app-url";
import type { HqResult } from "./actions";

/**
 * Card payment setup is HQ's job: venue logins (owners included) never see
 * or enter payment keys. Keys go in here, or as DOJO_*_<code> variables on
 * the guest site in Railway; either way the guest site holds them.
 */

async function hqVenue(venueId: string) {
  return asSystem("hq", () =>
    prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, slug: true, name: true, companyId: true, paymentAccount: { select: { id: true, code: true } } } }),
  );
}

/** A code no other account has: the venue's own, with a short suffix if it's taken. */
async function freeAccountCode(slug: string): Promise<string> {
  const base = accountCodeFor(slug).slice(0, 34);
  for (let i = 0; i < 20; i++) {
    const code = i === 0 ? base : `${base}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    if (!(await asSystem("hq", () => prisma.paymentAccount.findUnique({ where: { code }, select: { id: true } })))) return code;
  }
  throw new Error("Couldn't find a free payment account code.");
}

/** The venue's registered company name, which must match its payment contract. */
export async function saveLegalName(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const venue = await hqVenue(String(formData.get("venueId") ?? ""));
  if (!venue) return { error: "That venue no longer exists." };
  const legalEntityName = String(formData.get("legalEntityName") ?? "").trim().slice(0, 120) || null;
  await asSystem("hq", () => prisma.venue.update({ where: { id: venue.id }, data: { legalEntityName } }));
  await hqLog(hq.email, "Changed registered company name", venue.companyId, `${venue.name}: ${legalEntityName ?? "cleared"}`);
  revalidatePath(`/hq/companies/${venue.companyId}`);
  return { done: "Saved." };
}

/**
 * Connect a venue's Dojo account with its secret key: the guest site checks
 * it, sets up payment updates and keeps it encrypted. A venue without a
 * payment account gets its own first.
 */
export async function connectVenuePayments(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const venue = await hqVenue(String(formData.get("venueId") ?? ""));
  if (!venue) return { error: "That venue no longer exists." };
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  if (!apiKey) return { error: "Paste the secret key first." };

  let account = venue.paymentAccount;
  if (!account) {
    const code = await freeAccountCode(venue.slug);
    account = await asSystem("hq", async () => {
      const a = await prisma.paymentAccount.create({ data: { code, name: venue.name, companyId: venue.companyId }, select: { id: true, code: true } });
      await prisma.venue.update({ where: { id: venue.id }, data: { paymentAccountId: a.id } });
      return a;
    });
  }
  const res = await connectPaymentAccount(account.code, apiKey, hq.name);
  if (!res.ok) return { error: res.error };
  await hqLog(hq.email, "Connected card payments", venue.companyId, `${venue.name} (${account.code}), ${res.data.env === "live" ? "live" : "test"} key${res.data.reused ? ", reused existing payment updates" : ""}`);
  revalidatePath(`/hq/companies/${venue.companyId}`);
  return { done: `Connected${res.data.env === "live" ? "" : " in test mode"}. Now run the £1 test.` };
}

/** A £1 payment to prove money reaches the venue's account; refunded once it goes through. Returns the payment page to open. */
export async function startVenuePaymentTest(_prev: HqResult, formData: FormData): Promise<HqResult & { checkoutUrl?: string }> {
  const hq = await requireHqSession();
  const venue = await hqVenue(String(formData.get("venueId") ?? ""));
  if (!venue?.paymentAccount) return { error: "Connect the payment account first." };
  const res = await startConnectionTest(venue.paymentAccount.code, `${staffAppUrl()}/hq/companies/${venue.companyId}?tab=payments&test=${venue.id}`);
  if (!res.ok) return { error: res.error };
  if (!res.data.checkoutUrl) return { error: "The payment service didn't return a payment page." };
  await hqLog(hq.email, "Started £1 payment test", venue.companyId, venue.name);
  revalidatePath(`/hq/companies/${venue.companyId}`);
  return { done: "Pay the £1 on the page that opened.", checkoutUrl: res.data.checkoutUrl };
}

export async function checkVenuePaymentTest(_prev: HqResult, formData: FormData): Promise<HqResult> {
  await requireHqSession();
  const venue = await hqVenue(String(formData.get("venueId") ?? ""));
  if (!venue?.paymentAccount) return { error: "No payment account." };
  const res = await checkConnectionTest(venue.paymentAccount.code);
  if (!res.ok) return { error: res.error };
  revalidatePath(`/hq/companies/${venue.companyId}`);
  return res.data.status === "passed" ? { done: "Paid and refunded. Payments are working." } : { done: "Not paid yet. It can take a minute." };
}

/** HQ has checked the venue's setup: switch its booking page on (or back off). Logged. */
export async function setVenueLaunched(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const venue = await hqVenue(String(formData.get("venueId") ?? ""));
  if (!venue) return { error: "That venue no longer exists." };
  const launch = formData.get("launch") === "on";
  await asSystem("hq", () =>
    prisma.venue.update({ where: { id: venue.id }, data: launch ? { launchedAt: new Date(), onlineBookingLive: true } : { launchedAt: null } }),
  );
  await hqLog(hq.email, launch ? "Switched venue live" : "Took venue offline", venue.companyId, venue.name);
  revalidatePath(`/hq/companies/${venue.companyId}`);
  return { done: launch ? `${venue.name} is taking online bookings.` : `${venue.name} is no longer taking online bookings.` };
}
