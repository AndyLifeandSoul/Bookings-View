/**
 * Licence maths for HQ and the owner reminders. Pure: no database.
 * Bookings never stop because of a licence; this only decides what HQ is
 * shown and when owners get a reminder.
 */
export type LicenceStatus = "TRIAL" | "ACTIVE" | "LAPSED" | "CANCELLED";
export const LICENCE_STATUSES: LicenceStatus[] = ["TRIAL", "ACTIVE", "LAPSED", "CANCELLED"];
export const LICENCE_LABEL: Record<LicenceStatus, string> = { TRIAL: "Trial", ACTIVE: "Active", LAPSED: "Lapsed", CANCELLED: "Cancelled" };
export const RENEWAL_WARNING_DAYS = 14;

export interface LicenceInput {
  licenceStatus: string;
  paidUntil: Date | null;
  pricePerVenuePence: number;
  venuesBilled: number | null;
}

const DAY = 24 * 60 * 60 * 1000;

/** Whole days from today to paidUntil (negative once it has passed), or null with no date. */
export function daysLeft(paidUntil: Date | null, today: Date): number | null {
  if (!paidUntil) return null;
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const p = Date.UTC(paidUntil.getUTCFullYear(), paidUntil.getUTCMonth(), paidUntil.getUTCDate());
  return Math.round((p - t) / DAY);
}

/**
 * What the owner should be told, if anything: "due" in the 14 days before
 * paidUntil, "lapsed" after it (or when HQ marked it lapsed). Nothing for
 * cancelled accounts or ones with no date.
 */
export function ownerReminder(l: LicenceInput, today: Date): { kind: "due" | "lapsed"; days: number | null } | null {
  if (l.licenceStatus === "CANCELLED") return null;
  if (l.licenceStatus === "LAPSED") return { kind: "lapsed", days: daysLeft(l.paidUntil, today) };
  const d = daysLeft(l.paidUntil, today);
  if (d == null) return null;
  if (d < 0) return { kind: "lapsed", days: d };
  if (d <= RENEWAL_WARNING_DAYS) return { kind: "due", days: d };
  return null;
}

/** Monthly value in pence: price per venue times venues billed (or the active venue count when not set). */
export function monthlyPence(l: LicenceInput, activeVenues: number): number {
  if (l.licenceStatus === "CANCELLED" || l.licenceStatus === "TRIAL") return 0;
  return l.pricePerVenuePence * (l.venuesBilled ?? activeVenues);
}

export function pounds(pence: number): string {
  return `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: pence % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}
