import { notFound, redirect } from "next/navigation";
import { getCurrentStaffSession, type LiveSession } from "@/lib/auth/session";
import { isHq } from "./is-hq-email";

export { isHq };

/**
 * BookMeIn HQ (/hq): where Appright adds companies and their owner logins.
 * It works across every company, so it's open only to HQ logins (root
 * emails in HQ_ADMIN_EMAILS plus the HQ team, see is-hq-email.ts), with
 * two-step sign-in on. Everyone else gets a plain "not found".
 */
export async function requireHqSession(): Promise<LiveSession> {
  const session = await getCurrentStaffSession();
  if (!session) redirect("/login");
  if (session.needsTwoStep) redirect("/account/security?required=1");
  if (!(await isHq(session))) notFound();
  return session;
}
