import type { StaffSessionClaims } from "@/lib/auth/session";

/**
 * Who to name in a booking's history (audit S4). Venue logins (STAFF) are
 * shared by everyone on shift, so every change to a booking made from one
 * asks the person for their name, sent as the `actedBy` form field, and the
 * history reads "Sophie (Arriba bar)". Owner and manager logins are
 * personal, so their own name is used and nothing is asked.
 */
export const ACTED_BY_FIELD = "actedBy";
export const NAME_NEEDED = "Add your name so the booking history shows who made this change.";

export function cleanActedBy(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  return name.length > 0 ? name : null;
}

export function sessionNeedsName(session: Pick<StaffSessionClaims, "role">): boolean {
  return session.role === "STAFF";
}

/** The history label, or null when a venue login didn't say who they are. */
export function actorLabel(session: Pick<StaffSessionClaims, "role" | "name">, actedBy: unknown): string | null {
  if (!sessionNeedsName(session)) return session.name;
  const person = cleanActedBy(actedBy);
  return person ? `${person} (${session.name})` : null;
}
