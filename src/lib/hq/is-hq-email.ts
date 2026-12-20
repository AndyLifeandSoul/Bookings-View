import { cache } from "react";
import { prisma } from "@/lib/db/client";

/**
 * Who can open BookMeIn HQ:
 *
 * - Root logins: emails listed in HQ_ADMIN_EMAILS (a Railway variable,
 *   comma-separated). They can't be removed from inside HQ, so HQ can never
 *   lock everyone out.
 * - The HQ team: logins added in HQ settings (HqMember), tied to the login
 *   itself rather than its email.
 *
 * Either way it has to be an owner login, and requireHqSession also needs
 * two-step sign-in on.
 */
export function isRootHqEmail(email: string): boolean {
  return rootHqEmails().includes(email.trim().toLowerCase());
}

export function rootHqEmails(): string[] {
  return (process.env.HQ_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

const isHqLogin = cache(async (staffUserId: string, email: string, role: string): Promise<boolean> => {
  if (role !== "OWNER") return false;
  if (isRootHqEmail(email)) return true;
  const member = await prisma.hqMember.findUnique({ where: { staffUserId }, select: { id: true } }).catch(() => null);
  return !!member;
});

/** Whether this login can open HQ. Once per request. */
export function isHq(session: { staffUserId: string; email: string; role: string }): Promise<boolean> {
  return isHqLogin(session.staffUserId, session.email, session.role);
}
