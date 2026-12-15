/**
 * Deciding whether a booking belongs to a guest we already have on file.
 * Pure functions only (no database), so the rule is easy to test and the
 * same file can live in both repos (lifeandsoul-bookings and Bookings-View).
 *
 * The rule (Andy, Dec 2026): compare name, email, phone and birthday. If 3
 * of the 4 match, it's the same guest and the odd one out is updated to
 * what they gave this time. When there's no birthday to compare, 2 of the
 * other 3 matching is enough, as long as email or phone is one of them.
 *
 * Written generally so it also copes with a field missing on one side (a
 * staff booking with no email, say): a field only counts when both sides
 * have it, and a booking is the same guest when
 *   - at least 2 fields match,
 *   - email or phone is one of them, and
 *   - at most 1 field is different.
 * With all four present that is exactly "3 of 4". Name alone is never
 * enough, and a shared email with a different name and phone (a partner
 * booking from the same inbox) is a different guest.
 */

export interface GuestDetails {
  name: string | null;
  email: string | null;
  phone: string | null;
  /** YYYY-MM-DD, or null. */
  birthday: string | null;
}

export type FieldName = "name" | "email" | "phone" | "birthday";

export interface MatchResult {
  same: boolean;
  matches: FieldName[];
  differs: FieldName[];
}

/** Lowercase, trimmed, single spaces. "  Sophie  BRINDLEY " -> "sophie brindley". */
export function nameKey(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return v || null;
}

/** Lowercase and trimmed. */
export function emailKey(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().toLowerCase();
  return v || null;
}

/**
 * Digits only, with a UK +44 / 0044 prefix turned back into the leading 0,
 * so "+44 7700 900123", "07700900123" and "(0)7700-900 123" all compare
 * equal. Anything shorter than 6 digits isn't a phone number we can trust
 * to tell people apart, so it gives null.
 */
export function phoneKey(raw: string | null | undefined): string | null {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("440")) d = d.slice(2);
  else if (d.startsWith("44") && d.length === 12) d = "0" + d.slice(2);
  return d.length >= 6 ? d : null;
}

/** A Date (stored as a date-only column) or string to YYYY-MM-DD. */
export function birthdayKey(raw: Date | string | null | undefined): string | null {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString().slice(0, 10);
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  return m ? m[1] : null;
}

function keyOf(field: FieldName, d: GuestDetails): string | null {
  switch (field) {
    case "name":
      return nameKey(d.name);
    case "email":
      return emailKey(d.email);
    case "phone":
      return phoneKey(d.phone);
    case "birthday":
      return birthdayKey(d.birthday);
  }
}

const FIELDS: FieldName[] = ["name", "email", "phone", "birthday"];

export function compareGuest(record: GuestDetails, booking: GuestDetails): MatchResult {
  const matches: FieldName[] = [];
  const differs: FieldName[] = [];
  for (const f of FIELDS) {
    const a = keyOf(f, record);
    const b = keyOf(f, booking);
    if (a == null || b == null) continue;
    (a === b ? matches : differs).push(f);
  }
  const contact = matches.includes("email") || matches.includes("phone");
  return { same: matches.length >= 2 && contact && differs.length <= 1, matches, differs };
}

/**
 * Picks the best record for a booking out of the candidates (those sharing
 * its email or phone): most fields matching wins, then the most recent
 * visit. Null when none of them is the same guest.
 */
export function pickGuest<T extends GuestDetails & { lastBookingDate: Date }>(
  candidates: T[],
  booking: GuestDetails,
): { record: T; result: MatchResult } | null {
  let best: { record: T; result: MatchResult } | null = null;
  for (const record of candidates) {
    const result = compareGuest(record, booking);
    if (!result.same) continue;
    if (
      !best ||
      result.matches.length > best.result.matches.length ||
      (result.matches.length === best.result.matches.length && record.lastBookingDate > best.record.lastBookingDate)
    ) {
      best = { record, result };
    }
  }
  return best;
}

export interface GuestUpdate {
  name?: string;
  email?: string;
  phone?: string;
  birthday?: string;
}

/**
 * What to change on a matched record. The one field that differs takes the
 * booking's value, but only when this is the guest's newest booking (so an
 * old booking linked late never rolls their details back). Blanks on the
 * record are always filled from the booking: that is how a birthday given
 * this time gets added. Nothing is ever cleared, a booking that leaves a
 * field empty just doesn't count for that field.
 */
export function guestUpdate(record: GuestDetails, booking: GuestDetails, result: MatchResult, isNewest: boolean): GuestUpdate {
  const out: GuestUpdate = {};
  const set = (f: FieldName) => {
    if (f === "name") out.name = booking.name!.trim().replace(/\s+/g, " ");
    if (f === "email") out.email = emailKey(booking.email)!;
    if (f === "phone") out.phone = booking.phone!.trim();
    if (f === "birthday") out.birthday = birthdayKey(booking.birthday)!;
  };
  for (const f of FIELDS) {
    const mine = keyOf(f, record);
    const theirs = keyOf(f, booking);
    if (theirs == null) continue;
    if (mine == null) set(f);
    else if (isNewest && result.differs.includes(f)) set(f);
  }
  return out;
}
