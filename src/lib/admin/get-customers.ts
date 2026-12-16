import { prisma } from "@/lib/db/client";
import { venueWhere, type VenueScope } from "@/lib/staff/venue-access";

export interface CustomerFilters {
  /** The venues the signed-in login can use (null for every venue). */
  scope: VenueScope;
  venueId?: string;
  marketingOptIn?: boolean;
  /** Bookings on or after this date (inclusive). */
  dateFrom?: Date;
  /** Bookings on or before this date (inclusive). */
  dateTo?: Date;
  /** 1-12 — customers whose customerDateOfBirth falls in this calendar month, any year. */
  birthdayMonth?: number;
}

export interface Customer {
  email: string | null;
  name: string;
  phone: string | null;
  dateOfBirth: Date | null;
  marketingOptIn: boolean;
  venueNames: string[];
  bookingCount: number;
  lastBookingDate: Date;
  /** The newest booking, used to open the profile without putting contact details in the URL. */
  latestBookingId: string;
}

/**
 * One row per customer, across every venue they've booked at — the admin
 * Customers page's data source. Bookings linked to a guest record (see
 * lib/customers/link.ts) are grouped by that record and show its details,
 * which are kept up to date as the guest books again. A booking not linked
 * yet falls back to the old grouping: by email (case-insensitively) when
 * a booking has one; a booking with no email (a same-day manual "Add
 * booking" with only a phone number — see Booking.customerEmail's doc
 * comment) is deduped by phone instead, and one with neither is never
 * merged with anything else (each such booking is its own "customer" row —
 * there's nothing to safely match it on). The most recent booking wins for
 * name/phone/DOB/marketing-opt-in (the freshest info about that person),
 * but venueNames/bookingCount reflect every booking, not just the latest.
 *
 * Filters apply to the underlying bookings *before* dedup — e.g. a venue
 * filter only counts a customer if they have a booking at that venue, a
 * date range only counts bookings within it — except birthdayMonth, which
 * is a property of the person, not a booking, so it's applied after dedup.
 */
export async function getCustomers(filters: CustomerFilters): Promise<Customer[]> {
  const bookings = await prisma.booking.findMany({
    where: {
      ...venueWhere(filters.scope, filters.venueId),
      // Walk-ins are table blockers, not customers — see Booking.isWalkIn's
      // doc comment. Excluded here so they never reach the Customers page or
      // (since this is that page's data source) its CSV export either.
      isWalkIn: false,
      ...(filters.dateFrom || filters.dateTo
        ? { date: { gte: filters.dateFrom, lte: filters.dateTo } }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      customerDateOfBirth: true,
      marketingOptIn: true,
      date: true,
      venue: { select: { name: true } },
      customer: { select: { id: true, name: true, email: true, phone: true, dateOfBirth: true, marketingOptIn: true } },
    },
  });

  const byKey = new Map<string, Customer>();
  // email:/phone: keys seen on linked bookings, so an older booking that
  // isn't linked yet joins the same row rather than appearing twice.
  const alias = new Map<string, string>();
  for (const b of bookings) {
    const emailKey = b.customerEmail ? `email:${b.customerEmail.toLowerCase()}` : null;
    const phoneKey = b.customerPhone ? `phone:${b.customerPhone.replace(/\s+/g, "")}` : null;
    let key: string;
    if (b.customer) {
      key = `guest:${b.customer.id}`;
      for (const k of [emailKey, phoneKey]) if (k && !alias.has(k)) alias.set(k, key);
    } else {
      const legacy = emailKey ?? phoneKey;
      key = (legacy && alias.get(legacy)) || legacy || `booking:${b.id}`;
    }
    const existing = byKey.get(key);
    if (!existing) {
      const g = b.customer;
      byKey.set(key, {
        // A linked guest shows their record's details only: a record can
        // lack an email the booking has (a partner booking from a shared
        // inbox), and that email belongs to someone else.
        email: g ? g.email : b.customerEmail,
        name: g?.name ?? b.customerName,
        phone: g ? g.phone : b.customerPhone,
        dateOfBirth: g ? g.dateOfBirth : b.customerDateOfBirth,
        marketingOptIn: g?.marketingOptIn ?? b.marketingOptIn,
        venueNames: [b.venue.name],
        bookingCount: 1,
        lastBookingDate: b.date,
        latestBookingId: b.id,
      });
    } else {
      existing.bookingCount += 1;
      if (!existing.venueNames.includes(b.venue.name)) existing.venueNames.push(b.venue.name);
      if (b.date > existing.lastBookingDate) existing.lastBookingDate = b.date;
    }
  }

  let customers = [...byKey.values()];

  if (filters.marketingOptIn !== undefined) {
    customers = customers.filter((c) => c.marketingOptIn === filters.marketingOptIn);
  }
  if (filters.birthdayMonth) {
    customers = customers.filter((c) => c.dateOfBirth != null && c.dateOfBirth.getUTCMonth() + 1 === filters.birthdayMonth);
  }

  return customers.sort((a, b) => a.name.localeCompare(b.name));
}
