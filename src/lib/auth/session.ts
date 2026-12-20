import { cache } from "react";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { cookies } from "next/headers";
import type { StaffRole } from "@/generated/prisma";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { VIEW_AS_COOKIE, readViewAs } from "@/lib/hq/view-as";
import { isHqEmail } from "@/lib/hq/is-hq-email";

export const SESSION_COOKIE_NAME = "ls_staff_session";

/**
 * 14 days, not a shorter/rolling session. Hospitality back-office logins
 * are often a shared laptop/tablet at the venue, not a personal device —
 * daily re-login would just get worked around by staff writing the
 * password on a sticky note. Revoking is immediate regardless: every
 * request re-reads the login from the database (loadLiveSession), so
 * switching a login off, changing its role or changing its password takes
 * effect on the next click (audit H3).
 */
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "AUTH_SECRET is missing or too short. Set it to a random string of at least 32 characters, " +
        "`openssl rand -base64 32` is a good way to generate one. This signs staff/admin login sessions; " +
        "treat it like any other secret (never commit it, rotate it if it leaks). This is a separate secret " +
        "from anything in lifeandsoul-bookings, the two apps don't need to agree on it.",
    );
  }
  return new TextEncoder().encode(secret);
}

export interface StaffSessionClaims extends JWTPayload {
  staffUserId: string;
  /// Null for OWNER/MANAGER — those roles are venue-independent (see
  /// StaffUser.venueId in schema.prisma) and aren't tied to one venue at
  /// login time. The admin app resolves which venue is currently being
  /// administered from the /admin/[venueSlug] route segment instead of
  /// relying on this — see requireAdminVenue(). A STAFF session always has
  /// these set (enforced at account-creation time, not by the DB).
  venueId: string | null;
  venueSlug: string | null;
  venueName: string | null;
  role: StaffRole;
  name: string;
  email: string;
}

export async function createSessionToken(claims: StaffSessionClaims): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

/** Returns null on any invalid/expired/missing token rather than throwing — callers just treat that as "not logged in". */
export async function verifySessionToken(token: string): Promise<StaffSessionClaims | null> {
  try {
    const { payload } = await jwtVerify<StaffSessionClaims>(token, getSecretKey());
    return payload;
  } catch {
    return null;
  }
}

export interface LiveSession extends StaffSessionClaims {
  /**
   * An owner or manager login without two-step sign-in. Those logins can
   * export every guest, so they're sent to set it up before anything else
   * (audit H8). Always false for venue (STAFF) logins.
   */
  needsTwoStep: boolean;
  /** The company this login belongs to. Everything it sees is that company's. */
  companyId: string;
  /** Set while an HQ login is viewing another company read-only (lib/hq/view-as.ts). */
  viewingAs?: { companyId: string; companyName: string; ownCompanyId: string };
}

/**
 * Checks a signed session against the login as it is now (audit H3): it
 * must still exist and be switched on, and the session must be newer than
 * the last password change (sessionsValidAfter). Role, name and venue come
 * from the database, not the cookie, so a role change applies at once.
 */
export async function loadLiveSession(token: string): Promise<LiveSession | null> {
  const claims = await verifySessionToken(token);
  if (!claims?.staffUserId) return null;
  // Finding the login comes before knowing its company, so it's deliberate cross-company work.
  const user = await asSystem("session", () => prisma.staffUser.findUnique({
    where: { id: claims.staffUserId },
    select: {
      companyId: true,
      active: true,
      role: true,
      name: true,
      email: true,
      totpEnabledAt: true,
      sessionsValidAfter: true,
      venue: { select: { id: true, slug: true, name: true } },
    },
  }));
  if (!user || !user.active) return null;
  if (user.role === "STAFF" && !user.venue) return null;
  if (user.sessionsValidAfter && (claims.iat ?? 0) < Math.floor(user.sessionsValidAfter.getTime() / 1000)) return null;
  return {
    ...claims,
    role: user.role,
    name: user.name,
    email: user.email,
    venueId: user.venue?.id ?? null,
    venueSlug: user.venue?.slug ?? null,
    venueName: user.venue?.name ?? null,
    needsTwoStep: user.role !== "STAFF" && !user.totpEnabledAt,
    companyId: user.companyId,
  };
}

/**
 * Reads and verifies the session cookie for the current request. Used by
 * Server Components/Route Handlers that need to know who's logged in (to
 * scope a query to their venue, or render their name) — separate from
 * middleware.ts, which is what actually blocks unauthenticated requests
 * from reaching anything but /login in the first place.
 */
export const getCurrentStaffSession = cache(async (): Promise<LiveSession | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await loadLiveSession(token);
  if (!session) return null;
  return withViewAs(session, cookieStore.get(VIEW_AS_COOKIE)?.value);
});

/**
 * An HQ login viewing a company sees that company as its owner would. Only
 * HQ owner logins, only with a genuine cookie they set; proxy.ts makes the
 * view read-only.
 */
async function withViewAs(session: LiveSession, cookie: string | undefined): Promise<LiveSession> {
  if (!cookie || session.role !== "OWNER" || !isHqEmail(session.email)) return session;
  const companyId = readViewAs(cookie, session.staffUserId);
  if (!companyId || companyId === session.companyId) return session;
  const company = await asSystem("hq-view", () => prisma.company.findUnique({ where: { id: companyId }, select: { id: true, name: true } }));
  if (!company) return session;
  return {
    ...session,
    companyId: company.id,
    venueId: null,
    venueSlug: null,
    venueName: null,
    viewingAs: { companyId: company.id, companyName: company.name, ownCompanyId: session.companyId },
  };
}

export function sessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
