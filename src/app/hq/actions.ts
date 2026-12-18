"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { hashPassword } from "@/lib/auth/password";
import { friendlyPassword } from "@/lib/auth/friendly-password";
import { clearFailures } from "@/lib/auth/login-guard";
import { slugify, SLUG_PATTERN } from "@/lib/venues/new-venue";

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
  await requireHqSession();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const ownerName = String(formData.get("ownerName") ?? "").trim().slice(0, 80);
  const ownerEmail = String(formData.get("ownerEmail") ?? "").trim().toLowerCase();
  const slug = slugify(String(formData.get("slug") ?? "") || name);
  if (!name) return { error: "Give the company a name." };
  if (!SLUG_PATTERN.test(slug)) return { error: "The short name can only use lower-case letters, numbers and hyphens." };
  if (!ownerName || !EMAIL.test(ownerEmail)) return { error: "Give the owner's name and a valid email." };

  return asSystem("hq", async () => {
    if (await prisma.company.findUnique({ where: { slug }, select: { id: true } })) return { error: `A company called ${slug} already exists.` };
    if (await prisma.staffUser.findUnique({ where: { email: ownerEmail }, select: { id: true } })) {
      return { error: `${ownerEmail} already has a login. Each login belongs to one company, so use a different email.` };
    }
    const company = await prisma.company.create({ data: { name, slug } });
    const password = await newOwner(company.id, ownerName, ownerEmail);
    revalidatePath("/hq");
    return { done: `${name} added. ${ownerName}'s password:`, password };
  });
}

/** Another owner login for a company (for example one for you to set it up with). */
export async function addOwner(_prev: HqResult, formData: FormData): Promise<HqResult> {
  await requireHqSession();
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
    revalidatePath("/hq");
    return { done: `${name} added. Their password:`, password };
  });
}

/** A new password for any login (signs it out everywhere and lifts a lockout). */
export async function resetLoginPassword(_prev: HqResult, formData: FormData): Promise<HqResult> {
  await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async () => {
    const user = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, email: true } });
    if (!user) return { error: "That login no longer exists." };
    const password = friendlyPassword();
    await prisma.staffUser.update({ where: { id }, data: { passwordHash: await hashPassword(password), sessionsValidAfter: new Date() } });
    await clearFailures(user);
    return { done: "New password:", password };
  });
}

/** For someone who has lost the phone with their authenticator app. */
export async function turnOffLoginTwoStep(_prev: HqResult, formData: FormData): Promise<HqResult> {
  await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async () => {
    const { count } = await prisma.staffUser.updateMany({
      where: { id },
      data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, failedLoginCount: 0, lockedUntil: null },
    });
    if (!count) return { error: "That login no longer exists." };
    revalidatePath("/hq");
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
  await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const own = formData.get("ownMicrosoft365") === "on";
  return asSystem("hq", async () => {
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
    if (!company) return { error: "That company no longer exists." };
    await prisma.company.update({ where: { id: companyId }, data: { ownMicrosoft365: own } });
    console.warn(`[hq] ${company.name} email switched to ${own ? "own Microsoft 365" : "Book Me In (SES)"}`);
    revalidatePath("/hq");
    return { done: own ? `${company.name} now sends from its own Microsoft 365.` : `${company.name} now sends through Book Me In.` };
  });
}
