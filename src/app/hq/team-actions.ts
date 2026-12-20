"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { isRootHqEmail } from "@/lib/hq/is-hq-email";
import { hqLog } from "@/lib/hq/log";
import type { HqResult } from "./actions";

/** HQ's own company (Appright Ltd): the only place HQ team members come from. */
function ownCompanyId(session: { companyId: string; viewingAs?: { ownCompanyId: string } }): string {
  return session.viewingAs?.ownCompanyId ?? session.companyId;
}

/** Adds one of your company's owner logins to HQ. */
export async function addHqMember(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const staffUserId = String(formData.get("staffUserId") ?? "");
  if (!staffUserId) return { error: "Pick who to add." };
  return asSystem("hq", async () => {
    const user = await prisma.staffUser.findUnique({ where: { id: staffUserId }, select: { email: true, name: true, role: true, active: true, companyId: true } });
    if (!user || user.companyId !== ownCompanyId(hq)) return { error: "Only owner logins in your own company can be added." };
    if (user.role !== "OWNER") return { error: `${user.name} isn't an owner login. Make them an owner first.` };
    if (!user.active) return { error: `${user.name}'s login is turned off.` };
    if (isRootHqEmail(user.email)) return { done: `${user.name} already has HQ.` };
    await prisma.hqMember.upsert({ where: { staffUserId }, update: {}, create: { staffUserId, addedBy: hq.email } });
    await hqLog(hq.email, "Added to HQ team", null, `${user.name}, ${user.email}`);
    revalidatePath("/hq", "layout");
    return { done: `${user.name} can now open HQ once two-step sign-in is on.` };
  });
}

/** Takes someone off the HQ team. Root logins (HQ_ADMIN_EMAILS) can't be removed here. */
export async function removeHqMember(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const staffUserId = String(formData.get("staffUserId") ?? "");
  const removed = await asSystem("hq", async () => {
    const member = await prisma.hqMember.findUnique({ where: { staffUserId } });
    if (!member) return null;
    const user = await prisma.staffUser.findUnique({ where: { id: staffUserId }, select: { email: true, name: true } });
    await prisma.hqMember.delete({ where: { staffUserId } });
    await hqLog(hq.email, "Removed from HQ team", null, user ? `${user.name}, ${user.email}` : staffUserId);
    return user ?? { name: "That login", email: "" };
  });
  if (!removed) return { error: "They're not on the HQ team." };
  revalidatePath("/", "layout");
  // Taking yourself off: HQ is gone, so go back to the app.
  if (staffUserId === hq.staffUserId) redirect("/admin");
  return { done: `${removed.name} no longer has HQ.` };
}
