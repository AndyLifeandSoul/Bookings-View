import { redirect } from "next/navigation";
import { getCurrentStaffSession, type StaffSessionClaims } from "@/lib/auth/session";

/**
 * Every admin server action calls this itself rather than trusting that a
 * page-level guard already ran: a Server Action is its own POST endpoint,
 * reachable directly, not just something rendered behind /admin/layout.tsx.
 * It stops a STAFF session (or an unauthenticated request) reaching /admin
 * at all. Which venues an owner or manager may act on is checked on top of
 * this: requireAdminVenue for pages, adminVenueById for actions and
 * requireAdminScope for cross-venue pages (see require-admin-venue.ts).
 * Owners can use every venue, a manager only the venues they've been given.
 */
export async function requireAdminSession(): Promise<StaffSessionClaims> {
  const session = await getCurrentStaffSession();
  if (!session) redirect("/login");
  if (session.role === "STAFF") redirect("/staff");
  if (session.needsTwoStep) redirect("/account/security?required=1");
  return session;
}
