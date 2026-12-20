"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { hashPassword } from "@/lib/auth/password";
import { friendlyPassword } from "@/lib/auth/friendly-password";
import { clearFailures } from "@/lib/auth/login-guard";
import { slugify, SLUG_PATTERN } from "@/lib/venues/new-venue";
import { hqLog } from "@/lib/hq/log";
import { LICENCE_STATUSES, type LicenceStatus } from "@/lib/hq/licence";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { VIEW_AS_COOKIE, viewAsCookieValue } from "@/lib/hq/view-as";
import { BUSINESS_TYPES, isBusinessType } from "@/lib/business/business-type";

/** A password is shown once, to pass on; only its hash is kept. */
export type HqResult = { error?: string; done?: string; password?: string } | undefined;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function newOwner(companyId: string, name: string, email: string) {
  const password = friendlyPassword();
  await prisma.staffUser.create({
    data: { companyId, name, email, role: "OWNER", venueId: null, passwordHash: await hashPassword(password) },
  });
  return password;
}

/** A new company and its first owner login. The owner then adds venues from Settings. */
export async function createCompany(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const ownerName = String(formData.get("ownerName") ?? "").trim().slice(0, 80);
  const ownerEmail = String(formData.get("ownerEmail") ?? "").trim().toLowerCase();
  const slug = slugify(String(formData.get("slug") ?? "") || name);
  if (!name) return { error: "Give the company a name." };
  if (!SLUG_PATTERN.test(slug)) return { error: "The short name can only use lower-case letters, numbers and hyphens." };
  if (!ownerName || !EMAIL.test(ownerEmail)) return { error: "Give the owner's name and a valid email." };
  const businessType = formData.get("businessType") ?? "HOSPITALITY";
  if (!isBusinessType(businessType)) return { error: "Pick what kind of business it is." };

  return asSystem("hq", async () => {
    if (await prisma.company.findUnique({ where: { slug }, select: { id: true } })) return { error: `A company called ${slug} already exists.` };
    if (await prisma.staffUser.findUnique({ where: { email: ownerEmail }, select: { id: true } })) {
      return { error: `${ownerEmail} already has a login. Each login belongs to one company, so use a different email.` };
    }
    const trial = formData.get("trial") === "on";
    const today = new Date();
    const company = await prisma.company.create({
      data: {
        name,
        slug,
        businessType,
        licenceStatus: trial ? "TRIAL" : "ACTIVE",
        licenceStartsOn: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())),
        billingName: ownerName,
        billingEmail: ownerEmail,
      },
    });
    const password = await newOwner(company.id, ownerName, ownerEmail);
    await hqLog(hq.email, "Added company", company.id, `${name}, ${BUSINESS_TYPES[businessType].label.toLowerCase()}, owner ${ownerEmail}${trial ? ", on trial" : ""}`);
    revalidatePath("/hq", "layout");
    return { done: `${name} added. ${ownerName}'s password:`, password };
  });
}

/** Another owner login for a company (for example one for you to set it up with). */
export async function addOwner(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!name || !EMAIL.test(email)) return { error: "Give a name and a valid email." };
  return asSystem("hq", async () => {
    if (!(await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } }))) return { error: "That company no longer exists." };
    if (await prisma.staffUser.findUnique({ where: { email }, select: { id: true } })) {
      return { error: `${email} already has a login. Each login belongs to one company, so use a different email.` };
    }
    const password = await newOwner(companyId, name, email);
    await hqLog(hq.email, "Added owner login", companyId, email);
    revalidatePath("/hq", "layout");
    return { done: `${name} added. Their password:`, password };
  });
}

/** A new password for any login (signs it out everywhere and lifts a lockout). */
export async function resetLoginPassword(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async () => {
    const user = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, email: true, companyId: true } });
    if (!user) return { error: "That login no longer exists." };
    await hqLog(hq.email, "New password", user.companyId, user.email);
    const password = friendlyPassword();
    await prisma.staffUser.update({ where: { id }, data: { passwordHash: await hashPassword(password), sessionsValidAfter: new Date() } });
    await clearFailures(user);
    return { done: "New password:", password };
  });
}

/** For someone who has lost the phone with their authenticator app. */
export async function turnOffLoginTwoStep(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async () => {
    const { count } = await prisma.staffUser.updateMany({
      where: { id },
      data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, failedLoginCount: 0, lockedUntil: null },
    });
    if (!count) return { error: "That login no longer exists." };
    const u = await prisma.staffUser.findUnique({ where: { id }, select: { email: true, companyId: true } });
    await hqLog(hq.email, "Turned off two-step", u?.companyId, u?.email);
    revalidatePath("/hq", "layout");
    return { done: "Two-step sign-in is off. They'll be asked to set it up again when they sign in." };
  });
}

/**
 * Moves a company's email between Book Me In's own (Amazon SES, relayed
 * replies) and its own Microsoft 365. Takes effect on the next email, no
 * deploy. Replies to emails already sent through Book Me In keep being
 * relayed either way.
 */
export async function setCompanyEmail(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const own = formData.get("ownMicrosoft365") === "on";
  return asSystem("hq", async () => {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
    if (!company) return { error: "That company no longer exists." };
    await prisma.company.update({ where: { id: companyId }, data: { ownMicrosoft365: own } });
    console.warn(`[hq] ${company.name} email switched to ${own ? "own Microsoft 365" : "Book Me In (SES)"}`);
    await hqLog(hq.email, "Changed email sending", companyId, own ? "Own Microsoft 365" : "Book Me In");
    revalidatePath("/hq", "layout");
    return { done: own ? `${company.name} now sends from its own Microsoft 365.` : `${company.name} now sends through Book Me In.` };
  });
}

const dateOrNull = (v: FormDataEntryValue | null): Date | null => {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return new Date(`${s}T00:00:00.000Z`);
};

/** The licence: status, price, venues billed, dates and who the bill goes to. */
export async function saveLicence(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const status = String(formData.get("licenceStatus") ?? "") as LicenceStatus;
  if (!LICENCE_STATUSES.includes(status)) return { error: "Pick a status." };
  const price = Math.round(Number(formData.get("pricePounds")) * 100);
  if (!Number.isFinite(price) || price < 0 || price > 10_000_00) return { error: "The price per venue doesn't look right." };
  const billedRaw = String(formData.get("venuesBilled") ?? "").trim();
  const venuesBilled = billedRaw === "" ? null : Math.trunc(Number(billedRaw));
  if (venuesBilled != null && (!Number.isFinite(venuesBilled) || venuesBilled < 0 || venuesBilled > 500)) return { error: "Venues billed should be a number, or blank for every active venue." };
  const billingEmail = String(formData.get("billingEmail") ?? "").trim().toLowerCase() || null;
  if (billingEmail && !EMAIL.test(billingEmail)) return { error: "The billing email doesn't look valid." };
  return asSystem("hq", async () => {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
    if (!company) return { error: "That company no longer exists." };
    const data = {
      licenceStatus: status,
      pricePerVenuePence: price,
      venuesBilled,
      licenceStartsOn: dateOrNull(formData.get("licenceStartsOn")),
      paidUntil: dateOrNull(formData.get("paidUntil")),
      billingName: String(formData.get("billingName") ?? "").trim().slice(0, 120) || null,
      billingEmail,
    };
    await prisma.company.update({ where: { id: companyId }, data });
    await hqLog(hq.email, "Updated licence", companyId, `${status}, £${(price / 100).toFixed(2)} per venue, paid until ${data.paidUntil?.toISOString().slice(0, 10) ?? "not set"}`);
    revalidatePath("/hq", "layout");
    return { done: "Licence saved." };
  });
}

/**
 * What kind of business the company is. Changing it only changes what the
 * company sees: no booking, table or setting is deleted, so switching back
 * brings everything back as it was.
 */
export async function setBusinessType(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const businessType = formData.get("businessType");
  if (!isBusinessType(businessType)) return { error: "Pick what kind of business it is." };
  return asSystem("hq", async () => {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { businessType: true } });
    if (!company) return { error: "That company no longer exists." };
    if (company.businessType === businessType) return { done: "No change." };
    await prisma.company.update({ where: { id: companyId }, data: { businessType } });
    await hqLog(hq.email, "Changed business type", companyId, `${BUSINESS_TYPES[company.businessType].label} to ${BUSINESS_TYPES[businessType].label}`);
    revalidatePath("/", "layout");
    return { done: `Now set up as ${BUSINESS_TYPES[businessType].label.toLowerCase()}.` };
  });
}

/** A note on a company, for support history and anything worth remembering. */
export async function addCompanyNote(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const body = String(formData.get("body") ?? "").trim().slice(0, 4000);
  if (!body) return { error: "Write the note first." };
  return asSystem("hq", async () => {
    await prisma.companyNote.create({ data: { companyId, body, pinned: formData.get("pinned") === "on", authorName: hq.name } });
    revalidatePath(`/hq/companies/${companyId}`);
    return { done: "Note added." };
  });
}

export async function toggleNotePin(_prev: HqResult, formData: FormData): Promise<HqResult> {
  await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async (): Promise<HqResult> => {
    const note = await prisma.companyNote.findUnique({ where: { id }, select: { pinned: true, companyId: true } });
    if (!note) return { error: "That note no longer exists." };
    await prisma.companyNote.update({ where: { id }, data: { pinned: !note.pinned } });
    revalidatePath(`/hq/companies/${note.companyId}`);
    return undefined;
  });
}

export async function deleteCompanyNote(_prev: HqResult, formData: FormData): Promise<HqResult> {
  await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async (): Promise<HqResult> => {
    const note = await prisma.companyNote.findUnique({ where: { id }, select: { companyId: true } });
    if (!note) return undefined;
    await prisma.companyNote.delete({ where: { id } });
    revalidatePath(`/hq/companies/${note.companyId}`);
    return undefined;
  });
}

/** Look at a company's app as its owner would, read-only, for an hour. Logged. */
export async function startViewAs(formData: FormData): Promise<void> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const company = await asSystem("hq", () => prisma.company.findUnique({ where: { id: companyId }, select: { id: true, name: true } }));
  if (!company) return;
  (await cookies()).set(VIEW_AS_COOKIE, viewAsCookieValue(hq.staffUserId, company.id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 3600 });
  await hqLog(hq.email, "Viewed as owner", company.id, company.name);
  redirect("/admin");
}

/** Who support emails go to, and whether live chat is switched on. */
export async function saveHqSettings(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const emails = String(formData.get("supportEmails") ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (emails.length === 0) return { error: "Add at least one email for support requests." };
  const bad = emails.find((e) => !EMAIL.test(e));
  if (bad) return { error: `${bad} doesn't look like an email.` };
  await asSystem("hq", () =>
    prisma.hqSetting.upsert({ where: { id: "hq" }, update: { supportEmails: emails.join(", ") }, create: { id: "hq", supportEmails: emails.join(", ") } }),
  );
  await hqLog(hq.email, "Changed support emails", null, emails.join(", "));
  revalidatePath("/hq", "layout");
  return { done: "Saved." };
}

export async function setChatOnline(formData: FormData): Promise<void> {
  const hq = await requireHqSession();
  const online = formData.get("online") === "on";
  await asSystem("hq", () => prisma.hqSetting.upsert({ where: { id: "hq" }, update: { chatOnline: online, hqSeenAt: new Date() }, create: { id: "hq", chatOnline: online, hqSeenAt: new Date() } }));
  await hqLog(hq.email, online ? "Went online for chat" : "Went offline for chat");
  revalidatePath("/hq", "layout");
}

/** Removes a website enquiry for good (a test, or spam). Logged. */
export async function deleteWebsiteEnquiry(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async (): Promise<HqResult> => {
    const e = await prisma.websiteEnquiry.findUnique({ where: { id }, select: { company: true, name: true, email: true } });
    if (!e) return { error: "That enquiry has already gone." };
    await prisma.websiteEnquiry.delete({ where: { id } });
    await hqLog(hq.email, "Deleted website enquiry", null, `${e.company}, ${e.name} (${e.email})`);
    revalidatePath("/hq", "layout");
    return { done: "Deleted." };
  });
}
