import { notFound, redirect } from "next/navigation";
import { getCurrentStaffSession, type LiveSession } from "@/lib/auth/session";

/**
 * BookMeIn HQ (/hq): where Appright adds companies and their owner logins.
 * It works across every company, so it's open only to owner logins whose
 * email is listed in HQ_ADMIN_EMAILS (a Railway variable, comma-separated),
 * with two-step sign-in on. Everyone else gets a plain "not found".
 */
export function isHqEmail(email: string): boolean {
  const allowed = (process.env.HQ_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export async function requireHqSession(): Promise<LiveSession> {
  const session = await getCurrentStaffSession();
  if (!session) redirect("/login");
  if (session.needsTwoStep) redirect("/account/security?required=1");
  if (session.role !== "OWNER" || !isHqEmail(session.email)) notFound();
  return session;
}
