/**
 * Longer minimum stays for bigger groups (BookingType.partyDurationRules).
 *
 * A venue can say "groups of 6 or more book for at least 2 hours", so the
 * kitchen has time to get food out and the table can still be turned at
 * peak. Each rule applies from its party size upwards; when a party reaches
 * more than one rule, the one with the largest fromPartySize wins. A rule
 * only ever raises the type's own minimum stay; it never lowers it and never
 * changes the maximum, so a rule can't open up a length the type doesn't
 * already allow.
 *
 * Kept identical in lifeandsoul-bookings and Bookings-View.
 */

export interface PartyDurationRule {
  /// The smallest party this rule applies to (inclusive).
  fromPartySize: number;
  /// The shortest stay a party this size can book, in minutes.
  minDurationMinutes: number;
}

/**
 * Reads the stored JSON, dropping anything malformed rather than throwing,
 * so one bad row can never take a venue's booking page down. Sorted by
 * fromPartySize, one rule per size.
 */
export function parsePartyDurationRules(value: unknown): PartyDurationRule[] {
  if (!Array.isArray(value)) return [];
  const bySize = new Map<number, PartyDurationRule>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const from = Number((raw as Record<string, unknown>).fromPartySize);
    const min = Number((raw as Record<string, unknown>).minDurationMinutes);
    if (!Number.isInteger(from) || from < 1 || from > 1000) continue;
    if (!Number.isInteger(min) || min < 15 || min > 24 * 60) continue;
    bySize.set(from, { fromPartySize: from, minDurationMinutes: min });
  }
  return [...bySize.values()].sort((a, b) => a.fromPartySize - b.fromPartySize);
}

/** The rule that applies to this party size, or null when none does. */
export function partyDurationRuleFor(rules: unknown, partySize: number): PartyDurationRule | null {
  let match: PartyDurationRule | null = null;
  for (const rule of parsePartyDurationRules(rules)) {
    if (partySize >= rule.fromPartySize) match = rule;
  }
  return match;
}

/** The type's minimum stay, raised by any rule for this party size. */
export function minDurationForParty(typeMinMinutes: number, rules: unknown, partySize: number): number {
  const rule = partyDurationRuleFor(rules, partySize);
  return rule ? Math.max(typeMinMinutes, rule.minDurationMinutes) : typeMinMinutes;
}

/** "2 hours", "90 minutes" style wording for messages to guests and staff. */
export function formatStay(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} minutes`;
  const hours = `${h} hour${h === 1 ? "" : "s"}`;
  return m === 0 ? hours : `${hours} ${m} minutes`;
}
