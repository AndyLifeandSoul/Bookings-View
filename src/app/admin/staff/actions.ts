"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { hashPassword } from "@/lib/auth/password";
import { friendlyPassword } from "@/lib/auth/friendly-password";
import { clearFailures } from "@/lib/auth/login-guard";
import type { ActionResult } from "@/components/action-form";
import type { StaffRole } from "@/generated/prisma";

const ROLES: StaffRole[] = ["OWNER", "MANAGER", "STAFF"];

/**
 * Managing logins is a step up from the rest of /admin (a MANAGER can edit
 * every venue's hours/booking-types/menus, but creating a login that can do
 * the same is a different level of trust) — restricted to OWNER, checked
 * here on every action rather than just by hiding the nav link, same
 * defense-in-depth reasoning as every other requireAdminSession() call.
 */
async function requireOwnerSession() {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") return { error: "Only an OWNER login can manage staff accounts." };
  return { session };
}

function generatePassword(): string {
  return friendlyPassword();
}

// Not `interface CreateStaffResult extends ActionResult` — ActionResult is
// a union (`{ error?: string } | void`), and TS can't extend a union via
// interface, only an intersection/object type. Plain union type instead,
// structurally compatible with ActionResult everywhere one is expected.
export type CreateStaffResult = { error?: string; generatedPassword?: string } | void;

/**
 * Mirrors scripts/create-staff-user.ts's rules exactly (that script's doc
 * comment explains the reasoning): STAFF requires a venue, OWNER/MANAGER
 * must not have one. The CLI script stays as a bootstrap path for the very
 * first OWNER account (before any login exists to create one from), this
 * is what real day-to-day account creation goes through afterward.
 */
export async function createStaffUser(formData: FormData): Promise<CreateStaffResult> {
  const access = await requireOwnerSession();
  if ("error" in access) return access;

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const roleRaw = String(formData.get("role") ?? "STAFF");
  const venueId = String(formData.get("venueId") ?? "").trim() || null;

  if (!name) return { error: "Name is required." };
  if (!email || !email.includes("@")) return { error: "A valid email is required." };
  if (!ROLES.includes(roleRaw as StaffRole)) return { error: `Invalid role: "${roleRaw}"` };
  const role = roleRaw as StaffRole;

  if (role === "STAFF" && !venueId) return { error: "STAFF accounts need a venue, its login is tied to one." };
  if (role !== "STAFF" && venueId) {
    return { error: `${role} accounts are venue-independent. Clear the venue, or pick STAFF instead.` };
  }
  if (venueId) {
    const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { id: true } });
    if (!venue) return { error: "Unknown venue." };
  }

  const existing = await prisma.staffUser.findUnique({ where: { email } });
  if (existing) return { error: `An account already exists for ${email}.` };

  const plaintextPassword = generatePassword();
  const passwordHash = await hashPassword(plaintextPassword);

  await prisma.staffUser.create({ data: { name, email, role, venueId, passwordHash } });
  revalidatePath("/admin/staff");
  return { generatedPassword: plaintextPassword };
}

export async function toggleStaffActive(formData: FormData): Promise<ActionResult> {
  const access = await requireOwnerSession();
  if ("error" in access) return access;

  const id = String(formData.get("id") ?? "");
  const staffUser = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, active: true } });
  if (!staffUser) return { error: "Account not found." };

  await prisma.staffUser.update({ where: { id }, data: { active: !staffUser.active } });
  revalidatePath("/admin/staff");
}

export async function resetStaffPassword(formData: FormData): Promise<CreateStaffResult> {
  const access = await requireOwnerSession();
  if ("error" in access) return access;

  const id = String(formData.get("id") ?? "");
  const staffUser = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!staffUser) return { error: "Account not found." };

  const plaintextPassword = generatePassword();
  const passwordHash = await hashPassword(plaintextPassword);
  // A new password signs that login out everywhere and lifts any lockout.
  await prisma.staffUser.update({ where: { id }, data: { passwordHash, sessionsValidAfter: new Date() } });
  await clearFailures(staffUser);

  return { generatedPassword: plaintextPassword };
}

/**
 * For a staff member who has lost the phone with their authenticator app:
 * switches their two-step sign-in off (and lifts any lockout) so they can
 * sign in with their password and set it up again.
 */
export async function turnOffStaffTwoStep(formData: FormData): Promise<ActionResult> {
  const access = await requireOwnerSession();
  if ("error" in access) return access;
  const id = String(formData.get("id") ?? "");
  const staffUser = await prisma.staffUser.findUnique({ where: { id }, select: { id: true } });
  if (!staffUser) return { error: "Account not found." };
  await prisma.staffUser.update({
    where: { id },
    data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, failedLoginCount: 0, lockedUntil: null },
  });
  revalidatePath("/admin/staff");
}

/** Lifts a lockout from too many wrong passwords or codes before the 15 minutes are up. */
export async function unlockStaff(formData: FormData): Promise<ActionResult> {
  const access = await requireOwnerSession();
  if ("error" in access) return access;
  const id = String(formData.get("id") ?? "");
  const staffUser = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, email: true } });
  if (staffUser) await clearFailures(staffUser);
  revalidatePath("/admin/staff");
}

/**
 * Sets the extra venues a STAFF login can also use (StaffUserVenue), for
 * venues sharing a building and a laptop. OWNER only, like the rest of
 * this page. Its own venue is never stored here.
 */
export async function setStaffExtraVenues(formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (session.role !== "OWNER") return { error: "Only owners can change staff access." };
  const id = String(formData.get("id") ?? "");
  const user = await prisma.staffUser.findUnique({ where: { id }, select: { id: true, role: true, venueId: true } });
  if (!user) return { error: "That account no longer exists." };
  if (user.role !== "STAFF") return { error: "Owners and managers already see every venue." };
  const wanted = formData.getAll("extraVenueId").map(String).filter((v) => v && v !== user.venueId);
  const valid = wanted.length ? await prisma.venue.findMany({ where: { id: { in: wanted } }, select: { id: true } }) : [];
  await prisma.$transaction([
    prisma.staffUserVenue.deleteMany({ where: { staffUserId: id } }),
    prisma.staffUserVenue.createMany({ data: valid.map((v) => ({ staffUserId: id, venueId: v.id })) }),
  ]);
  revalidatePath("/admin/staff");
}
