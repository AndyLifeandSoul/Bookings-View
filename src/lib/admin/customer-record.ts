import { prisma } from "@/lib/db/client";
import { linkBookingToGuest } from "@/lib/customers/link";
import { phoneKey } from "@/lib/customers/match";

/**
 * The Customer table (see its doc comment in schema.prisma) is a durable,
 * cross-venue record keyed by email (lowercased) when present, else phone
 * (whitespace stripped) - the exact same identity get-customers.ts and the
 * data-retention cron use. This module is the shared read/write surface for
 * the two staff-facing features that touch it directly: editing a
 * customer's staff notes, and the on-demand GDPR erasure action. Both key
 * on that same identity so all four places (this file, get-customers.ts,
 * the cron's reconcile, the cron's scrub) agree on what "one customer" is.
 */

export interface CustomerIdentity {
  /** The guest record the booking is linked to (see lib/customers/link.ts), when it is. */
  customerId: string | null;
  /** The company the booking belongs to. Guest records never cross companies. */
  companyId: string;
  /** Lowercased, or null. */
  email: string | null;
  /** Whitespace stripped, or null. */
  phone: string | null;
}

/**
 * Normalises a booking's raw customerEmail/customerPhone into the same
 * identity key everything else uses, or null when the booking has neither
 * (an "unmergeable singleton" - see get-customers.ts - which can't own a
 * Customer row, and so can't own staff notes either).
 */
export function customerIdentity(email: string | null, phone: string | null, customerId: string | null, companyId: string): CustomerIdentity | null {
  const normEmail = email ? email.trim().toLowerCase() : null;
  const normPhone = phone ? phone.replace(/\s+/g, "") : null;
  if (!normEmail && !normPhone && !customerId) return null;
  return { customerId, companyId, email: normEmail, phone: normEmail ? null : normPhone };
}

/**
 * Finds the Customer row for an identity: the linked one when the booking
 * is linked, otherwise the old way (by email, else phone). Null if there's
 * none yet (the booking hasn't been linked and nothing was saved by hand).
 */
async function findCustomerRow(identity: CustomerIdentity) {
  if (identity.customerId) {
    const row = await prisma.customer.findFirst({ where: { id: identity.customerId, companyId: identity.companyId } });
    if (row) return row;
  }
  if (identity.email) {
    return prisma.customer.findUnique({ where: { companyId_email: { companyId: identity.companyId, email: identity.email } } });
  }
  if (!identity.phone) return null;
  return prisma.customer.findFirst({ where: { companyId: identity.companyId, email: null, phone: identity.phone } });
}

/**
 * The row to save staff notes, tags and allergies against: the existing
 * one, or the booking is linked now (which finds or starts the guest's
 * record by the usual rule).
 */
async function rowForSaving(identity: CustomerIdentity, bookingId: string | undefined) {
  const existing = await findCustomerRow(identity);
  if (existing || !bookingId) return existing;
  const id = await linkBookingToGuest(bookingId);
  return id ? prisma.customer.findUnique({ where: { id } }) : null;
}

/** The staff notes stored for this identity, or "" if there's no row / no note yet. */
export async function getStaffNotes(identity: CustomerIdentity): Promise<string> {
  const row = await findCustomerRow(identity);
  return row?.staffNotes ?? "";
}

/**
 * Sets (or clears, with an empty note) the staff notes for a customer,
 * creating the Customer row if the reconciliation cron hasn't yet. The cron
 * only ever writes name/dateOfBirth/marketingOptIn/lastBookingDate (see
 * reconcileCustomers), never staffNotes, so a row created here purely to
 * hold a note is safely filled in by the cron on its next run without ever
 * clobbering the note. `name` and `seedBookingDate` are only used when
 * creating the row (from the booking the note was entered against); on an
 * existing row only staffNotes changes.
 */
export async function setStaffNotes(params: {
  identity: CustomerIdentity;
  /** The booking the note was entered against, linked to its guest if it isn't yet. */
  bookingId?: string;
  name: string;
  seedBookingDate: Date;
  notes: string;
}): Promise<void> {
  const staffNotes = params.notes.trim() || null;
  const { identity } = params;

  const existing = await rowForSaving(identity, params.bookingId);
  if (existing) {
    await prisma.customer.update({ where: { id: existing.id }, data: { staffNotes } });
    return;
  }

  await prisma.customer.create({
    data: {
      companyId: identity.companyId,
      email: identity.email,
      phone: identity.phone,
      phoneKey: phoneKey(identity.phone),
      name: params.name,
      lastBookingDate: params.seedBookingDate,
      staffNotes,
    },
  });
}

/**
 * On-demand GDPR erasure: scrubs a customer's personal data immediately,
 * regardless of any retention window, for a "delete my data" request. Nulls
 * the identity fields on every one of their Booking rows (the booking
 * itself survives - id/date/status/party size stay, only who it was for is
 * removed) and deletes their Customer row (which takes staffNotes with it).
 * This is the same scrub the data-retention cron's scrubExpiredCustomers
 * applies on a timer, just triggered by staff on request; kept as its own
 * copy here rather than shared because the cron lives in the other repo
 * (lifeandsoul-bookings), like the rest of what these two duplicate.
 *
 * Returns how many Booking rows were scrubbed, for the confirmation
 * message. A no-op (0 bookings, no Customer row) is not an error - it just
 * means there was nothing left to erase.
 */
export async function eraseCustomerData(identity: CustomerIdentity): Promise<{ bookingsScrubbed: number }> {
  // Everything that could say who the guest was or something about them:
  // their contact details, their own notes, allergies and staff notes. The
  // booking itself (date, time, party size, status, money) stays for the
  // venue's records and reports.
  const scrubData = {
    customerName: "Deleted customer",
    customerEmail: null,
    customerPhone: null,
    customerDateOfBirth: null,
    marketingOptIn: false,
    notes: null,
    dietaryNotes: null,
    staffNotes: null,
  };

  const linked = identity.customerId
    ? (await prisma.booking.findMany({ where: { companyId: identity.companyId, customerId: identity.customerId }, select: { id: true } })).map((r) => r.id)
    : [];
  // A linked guest's other bookings are found by the link; email/phone only
  // picks up bookings not linked to anyone yet, so a partner sharing the
  // same inbox (linked to their own record) is never erased with them.
  const unlinkedOnly = { companyId: identity.companyId, ...(identity.customerId ? { customerId: null } : {}) };
  let bookingIds: string[];
  if (identity.email) {
    const rows = await prisma.booking.findMany({
      where: { ...unlinkedOnly, customerEmail: { equals: identity.email, mode: "insensitive" } },
      select: { id: true },
    });
    bookingIds = rows.map((r) => r.id);
  } else {
    // Phone-only: Booking.customerPhone is stored raw (whitespace and all)
    // while Customer.phone is stored stripped, so no single query can
    // compare them - fetch candidates and match in JS. Same approach as the
    // cron's scrubExpiredCustomers.
    const candidates = await prisma.booking.findMany({
      where: { ...unlinkedOnly, customerEmail: null, customerPhone: { not: null } },
      select: { id: true, customerPhone: true },
    });
    bookingIds = identity.phone ? candidates.filter((b) => b.customerPhone!.replace(/\s+/g, "") === identity.phone).map((b) => b.id) : [];
  }
  bookingIds = [...new Set([...linked, ...bookingIds])];

  // Waiting list and guest list entries are kept by email/phone, not by
  // booking. Phone numbers there are stored as typed, so match stripped.
  const samePhone = (p: string | null) => !!p && p.replace(/\s+/g, "") === identity.phone;
  const [waitIds, guestIds] = identity.email
    ? [null, null]
    : [
        (await prisma.waitlistEntry.findMany({ where: { companyId: identity.companyId, phone: { not: null } }, select: { id: true, phone: true } })).filter((w) => samePhone(w.phone)).map((w) => w.id),
        (await prisma.guestListEntry.findMany({ where: { companyId: identity.companyId, phone: { not: null } }, select: { id: true, phone: true } })).filter((g) => samePhone(g.phone)).map((g) => g.id),
      ];
  const byEmail = identity.email ? { companyId: identity.companyId, email: { equals: identity.email, mode: "insensitive" as const } } : null;

  const [updated] = await prisma.$transaction([
    prisma.booking.updateMany({ where: { id: { in: bookingIds } }, data: scrubData }),
    // Emails to and from the guest about those bookings, copies of which
    // would otherwise keep their name, address and anything they wrote.
    prisma.message.deleteMany({ where: { bookingId: { in: bookingIds } } }),
    prisma.waitlistEntry.deleteMany({ where: byEmail ?? { id: { in: waitIds! } } }),
    prisma.guestListEntry.deleteMany({ where: byEmail ?? { id: { in: guestIds! } } }),
    prisma.customer.deleteMany({
      where: {
        companyId: identity.companyId,
        OR: [
          ...(identity.customerId
            ? [{ id: identity.customerId }]
            : identity.email
              ? [{ email: identity.email }]
              : identity.phone
                ? [{ email: null, phone: identity.phone }]
                : []),
        ],
      },
    }),
  ]);
  return { bookingsScrubbed: updated.count };
}

export interface CustomerProfile {
  tags: string[];
  allergies: string;
  staffNotes: string;
}

/** Tags, allergies and notes for this identity (empty when there's no Customer row yet). */
export async function getCustomerProfile(identity: CustomerIdentity): Promise<CustomerProfile> {
  const row = await findCustomerRow(identity);
  return { tags: row?.tags ?? [], allergies: row?.allergies ?? "", staffNotes: row?.staffNotes ?? "" };
}

/** Saves tags, allergies and notes, creating the Customer row if needed (same rules as setStaffNotes). */
export async function setCustomerProfile(params: {
  identity: CustomerIdentity;
  /** The booking the profile was opened from, linked to its guest if it isn't yet. */
  bookingId?: string;
  name: string;
  seedBookingDate: Date;
  tags: string[];
  allergies: string;
  notes: string;
}): Promise<void> {
  const data = {
    tags: [...new Set(params.tags.map((t) => t.trim()).filter(Boolean))].slice(0, 12),
    allergies: params.allergies.trim() || null,
    staffNotes: params.notes.trim() || null,
  };
  const existing = await rowForSaving(params.identity, params.bookingId);
  if (existing) {
    await prisma.customer.update({ where: { id: existing.id }, data });
    return;
  }
  await prisma.customer.create({
    data: { companyId: params.identity.companyId, email: params.identity.email, phone: params.identity.phone, phoneKey: phoneKey(params.identity.phone), name: params.name, lastBookingDate: params.seedBookingDate, ...data },
  });
}

export interface GuestVisit {
  id: string;
  date: Date;
  startTime: string;
  partySize: number;
  status: string;
  venueName: string;
  venueSlug: string;
  typeName: string;
  paidPence: number;
}

/** Every booking this person has made, at any venue, newest first. */
export async function guestHistory(identity: CustomerIdentity): Promise<GuestVisit[]> {
  const select = {
    id: true,
    date: true,
    startTime: true,
    partySize: true,
    status: true,
    customerPhone: true,
    venue: { select: { name: true, slug: true } },
    bookingType: { select: { name: true } },
    payments: { where: { status: { in: ["CAPTURED", "REFUNDED"] as ("CAPTURED" | "REFUNDED")[] } }, select: { amountInPence: true, refundedAmountInPence: true } },
  } as const;
  const orderBy = [{ date: "desc" as const }, { startTime: "desc" as const }];
  // Bookings linked to the guest's record, plus any not linked yet that
  // match the old way (by email, else phone).
  const linked = identity.customerId ? await prisma.booking.findMany({ where: { companyId: identity.companyId, customerId: identity.customerId }, orderBy, select }) : [];
  const legacy = identity.email
    ? await prisma.booking.findMany({ where: { companyId: identity.companyId, customerId: null, customerEmail: { equals: identity.email, mode: "insensitive" } }, orderBy, select })
    : identity.phone
      ? (
          await prisma.booking.findMany({
            where: { companyId: identity.companyId, customerId: null, customerEmail: null, customerPhone: { not: null } },
            orderBy,
            select,
          })
        ).filter((b) => b.customerPhone!.replace(/\s+/g, "") === identity.phone)
      : [];
  const seen = new Set<string>();
  const rows = [...linked, ...legacy]
    .filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true)))
    .sort((a, b) => b.date.getTime() - a.date.getTime() || b.startTime.localeCompare(a.startTime));
  return rows.map((b) => ({
    id: b.id,
    date: b.date,
    startTime: b.startTime,
    partySize: b.partySize,
    status: b.status,
    venueName: b.venue.name,
    venueSlug: b.venue.slug,
    typeName: b.bookingType.name,
    paidPence: b.payments.reduce((s, p) => s + p.amountInPence - p.refundedAmountInPence, 0),
  }));
}

/** The headline numbers for a guest: visits so far, no-shows, cancellations, spend online. */
export function guestStats(visits: GuestVisit[], today = new Date()) {
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const past = visits.filter((v) => v.date.getTime() < todayUtc);
  const came = past.filter((v) => v.status === "COMPLETED" || v.status === "CONFIRMED");
  return {
    visits: came.length,
    noShows: visits.filter((v) => v.status === "NO_SHOW").length,
    cancellations: visits.filter((v) => v.status === "CANCELLED").length,
    upcoming: visits.filter((v) => v.date.getTime() >= todayUtc && (v.status === "CONFIRMED" || v.status === "PENDING_PAYMENT" || v.status === "ENQUIRY")).length,
    spentPence: visits.reduce((s, v) => s + v.paidPence, 0),
    lastVisit: came[0]?.date ?? null,
  };
}
