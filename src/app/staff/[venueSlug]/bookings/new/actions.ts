"use server";

import { randomBytes } from "node:crypto";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { findTableConflicts } from "@/lib/staff/table-conflicts";
import { formatBookingRef } from "@/lib/bookings/booking-reference";
import type { ActionResult } from "@/components/action-form";
import { sendBookingConfirmationEmail } from "@/lib/email/send-booking-confirmation";
import { logBookingEvent } from "@/lib/bookings/events";
import { isOccasion } from "@/lib/bookings/occasions";
import { computeTableAvailability, type TableAvailabilityInfo } from "@/lib/staff/recommend-tables";
import { clock } from "@/lib/time/clock";
import { canUseVenue } from "@/lib/staff/venue-access";
import { actorLabel, sessionNeedsName } from "@/lib/staff/actor";
import { nightRange } from "@/lib/bookings/night-time";
import { withVenueDayLock } from "@/lib/bookings/venue-day-lock";
import { linkBookingToGuest } from "@/lib/customers/link";

/** Same "trust nothing but the session" shape as the booking-details actions - see that file's requireVenueAccess doc comment. */
async function requireVenueAccess(venueId: string): Promise<{ ok: true } | { error: string }> {
  const session = await getCurrentStaffSession();
  if (!session) return { error: "Not signed in." };
  if (!(await canUseVenue(session, venueId))) {
    return { error: "That venue isn't yours." };
  }
  return { ok: true };
}

function todayUtcDateOnly(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Manual "Add booking" - a phoned-in or walk-in booking staff enter
 * directly, skipping the customer widget's availability/deposit flow
 * entirely (this always creates a CONFIRMED booking with a table already
 * picked, not something needing payment or slot validation). Per Andy's
 * rules: a same-day booking only needs a time, name, table and booking
 * type - no contact details required (someone booking a table for tonight
 * over the phone doesn't need to give an email). A future-dated booking
 * needs a name and at least one of email/phone, plus who took it, since
 * there's no other record of that conversation.
 */
export async function createManualBooking(formData: FormData): Promise<ActionResult> {
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId);
  if ("error" in access) return access;

  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    select: { id: true, slug: true, bookingCode: true, name: true, email: true, logoUrl: true, logoImageType: true, brandColorHex: true, address: true, phone: true },
  });
  if (!venue) return { error: "Unknown venue." };

  const dateStr = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return { error: "A valid date is required." };
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  const isSameDay = date.getTime() === todayUtcDateOnly().getTime();

  const startRaw = String(formData.get("startTime") ?? "").trim();
  const endRaw = String(formData.get("endTime") ?? "").trim();
  if (!/^\d{1,2}:\d{2}$/.test(startRaw) || !/^\d{1,2}:\d{2}$/.test(endRaw)) {
    return { error: "Start and end time are required." };
  }
  // 00:30 on Friday's booking means Friday night (stored 24:30), audit D2.
  const { startTime, endTime } = nightRange(startRaw, endRaw);

  const bookingTypeId = String(formData.get("bookingTypeId") ?? "");
  const bookingType = await prisma.bookingType.findFirst({ where: { id: bookingTypeId, venueId } });
  if (!bookingType) return { error: "Pick a booking type." };

  const customerName = String(formData.get("customerName") ?? "").trim();
  if (!customerName) return { error: "Customer name is required." };
  const customerEmail = String(formData.get("customerEmail") ?? "").trim();
  const customerPhone = String(formData.get("customerPhone") ?? "").trim();
  const takenByStaffName = String(formData.get("takenByStaffName") ?? "").trim() || null;

  const partySizeRaw = Number(formData.get("partySize"));
  if (!Number.isFinite(partySizeRaw) || partySizeRaw < 1) return { error: "Party size must be at least 1." };
  const partySize = Math.trunc(partySizeRaw);

  const tableIds = formData.getAll("tableIds").map(String).filter(Boolean);
  const occasionRaw = String(formData.get("occasion") ?? "").trim();
  const occasion = occasionRaw && isOccasion(occasionRaw) ? occasionRaw : null;
  const dietaryNotes = String(formData.get("dietaryNotes") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const staffNotes = String(formData.get("staffNotes") ?? "").trim() || null;
  const sendEmail = formData.get("sendEmail") !== "off";

  // A type that counts places per session never uses tables.
  const ticketed = bookingType.capacityMode === "TICKETED";
  if (ticketed) tableIds.length = 0;

  if (isSameDay) {
    if (tableIds.length === 0 && !ticketed) return { error: "A same-day booking needs at least one table." };
  } else {
    if (!customerEmail && !customerPhone) {
      return { error: "A future-dated booking needs an email or phone number for the customer." };
    }
    if (!takenByStaffName) return { error: "Enter who took this booking." };
  }
  if (customerEmail && !customerEmail.includes("@")) return { error: "Email doesn't look valid." };
  const session = await getCurrentStaffSession();
  if (!session) return { error: "Not signed in." };
  // A venue login is shared, so the person always says who they are (audit S4).
  if (sessionNeedsName(session) && !takenByStaffName) return { error: "Enter your name in Taken by." };
  const actor = takenByStaffName ? actorLabel(session, takenByStaffName) ?? takenByStaffName : session.name;

  if (tableIds.length > 0) {
    const validTables = await prisma.table.count({ where: { id: { in: tableIds }, venueId } });
    if (validTables !== tableIds.length) return { error: "One or more selected tables don't belong to this venue." };

  }

  // Table check and write under the venue's lock for that night, so an
  // online booking can't take the table in between (audit D3).
  const booking = await withVenueDayLock(venueId, date, async (tx) => {
    if (ticketed) {
      const booked = await placesBooked(tx, { venueId, bookingTypeId, date, startTime });
      const left = (bookingType.ticketCapacity ?? 0) - booked;
      if (partySize > left) return { error: left > 0 ? `Only ${left} ${left === 1 ? "place" : "places"} left at ${clock(startTime)}.` : `The ${clock(startTime)} session is full.` };
    }
    if (tableIds.length > 0) {
      const conflicts = await findTableConflicts({ venueId, date, startTime, endTime, tableIds }, tx);
      if (conflicts.length > 0) {
        const names = [...new Set(conflicts.map((c) => `${c.tableLabel} (${c.customerName}, ${clock(c.startTime)}-${clock(c.endTime)})`))];
        return { error: `Can't book, already booked at this time: ${names.join(", ")}.` };
      }
    }
    let bookingRef: string | null = null;
    if (venue.bookingCode) {
      const updated = await tx.venue.update({
        where: { id: venue.id },
        data: { bookingRefCounter: { increment: 1 } },
        select: { bookingRefCounter: true },
      });
      bookingRef = formatBookingRef(venue.bookingCode, date, updated.bookingRefCounter);
    }

    return tx.booking.create({
      data: {
        venueId,
        bookingTypeId,
        bookingRef,
        date,
        startTime,
        endTime,
        partySize,
        status: "CONFIRMED",
        source: "PHONE",
        manageToken: randomBytes(24).toString("base64url"),
        customerName,
        customerEmail: customerEmail || null,
        customerPhone: customerPhone || null,
        takenByStaffName,
        occasion,
        dietaryNotes,
        notes,
        staffNotes,
        channel: "phone",
        bookingTables: tableIds.length > 0 ? { create: tableIds.map((tableId) => ({ tableId })) } : undefined,
      },
    });
  });

  if ("error" in booking) return booking;
  await logBookingEvent({
    bookingId: booking.id,
    actor,
    kind: "created",
    detail: `Booked by staff for ${partySize} at ${clock(startTime)}`,
  });

  // File the booking against the guest's record (or start one). Never
  // throws; anything missed is picked up by the nightly job.
  await linkBookingToGuest(booking.id);

  // Fire the branded confirmation to the customer and log it on the
  // booking's message thread, exactly as the customer widget does. No-ops
  // when there's no email on file (a same-day phone booking may have none).
  if (sendEmail) await sendBookingConfirmationEmail({
    venue,
    bookingId: booking.id,
    bookingRef: booking.bookingRef,
    customerName,
    customerEmail,
    date,
    startTime,
    partySize,
    bookingTypeName: bookingType.name,
    isEnquiry: false,
    manageToken: booking.manageToken,
  });

  redirect(`/staff/${venueSlug}/diary?date=${dateStr}`);
}

export type { TableAvailabilityInfo } from "@/lib/staff/recommend-tables";

/** Places already taken in one session of a type that counts places (not cancelled, not checked out early). */
async function placesBooked(
  db: Pick<typeof prisma, "booking">,
  where: { venueId: string; bookingTypeId: string; date: Date; startTime: string },
): Promise<number> {
  const r = await db.booking.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { partySize: true } });
  return r._sum.partySize ?? 0;
}

/** The Add booking form's "N of M places left" for a type that counts places. */
export async function getSessionPlaces(params: { venueId: string; date: string; startTime: string; bookingTypeId: string }): Promise<{ booked: number }> {
  const access = await requireVenueAccess(params.venueId);
  if ("error" in access || !/^\d{4}-\d{2}-\d{2}$/.test(params.date) || !/^\d{1,2}:\d{2}$/.test(params.startTime)) return { booked: 0 };
  const { startTime } = nightRange(params.startTime, params.startTime);
  return { booked: await placesBooked(prisma, { venueId: params.venueId, bookingTypeId: params.bookingTypeId, date: new Date(`${params.date}T00:00:00.000Z`), startTime }) };
}

/** The "Add booking" form's live table picker, see computeTableAvailability. */
export async function getTableAvailability(params: {
  venueId: string;
  date: string;
  startTime: string;
  endTime: string;
  bookingTypeId: string;
  partySize: number;
}): Promise<TableAvailabilityInfo> {
  const access = await requireVenueAccess(params.venueId);
  if ("error" in access) return { unavailableTableIds: [], recommendedTableIds: [] };
  return computeTableAvailability(params);
}

export interface GuestMatch {
  key: string;
  name: string;
  email: string | null;
  phone: string | null;
  tags: string[];
  allergies: string | null;
  staffNotes: string | null;
  visits: number;
  noShows: number;
  /** Venues they've booked at, most recent first, e.g. ["DV8", "Rumba Congleton"]. */
  venues: string[];
}

/** How many guests the Add booking form shows at once. */
const GUEST_SEARCH_LIMIT = 8;

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
const digitsOf = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

/**
 * Live guest search for the Add booking form, as staff type: guests whose
 * name starts with what's typed (first name or surname), or whose email
 * starts with it, or whose phone number contains it. Searches every venue
 * in the company, not just this one, so a regular at one bar is found at
 * another.
 *
 * Kept light because it runs on almost every keystroke:
 * - it reads the Customer directory (one row per guest, rebuilt from the
 *   bookings every night and indexed for exactly this kind of search),
 *   plus only the last two days' bookings so today's new guests are found
 *   before that nightly rebuild;
 * - at most 8 guests come back, and the visit counts are worked out for
 *   those 8 only;
 * - the form waits for a short pause in typing and reuses earlier results
 *   where it can (see new-booking-form.tsx), so most keystrokes never reach
 *   the server.
 */
export async function searchGuests(venueId: string, query: string): Promise<GuestMatch[]> {
  const access = await requireVenueAccess(venueId);
  if ("error" in access) return [];
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { companyId: true } });
  if (!venue) return [];
  const companyId = venue.companyId;

  const digits = digitsOf(q);
  const isPhone = digits.length >= 4 && /^[+\d\s()-]+$/.test(q);
  const customerWhere = isPhone
    ? { phone: { contains: digits } }
    : {
        OR: [
          { name: { startsWith: q, mode: "insensitive" as const } },
          { name: { contains: ` ${q}`, mode: "insensitive" as const } },
          ...(q.length >= 3 ? [{ email: { startsWith: q, mode: "insensitive" as const } }] : []),
        ],
      };
  const bookingWhere = isPhone
    ? { customerPhone: { contains: digits } }
    : {
        OR: [
          { customerName: { startsWith: q, mode: "insensitive" as const } },
          { customerName: { contains: ` ${q}`, mode: "insensitive" as const } },
          ...(q.length >= 3 ? [{ customerEmail: { startsWith: q, mode: "insensitive" as const } }] : []),
        ],
      };
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);

  const [customers, recent] = await Promise.all([
    prisma.customer.findMany({
      where: { companyId, ...customerWhere },
      orderBy: { lastBookingDate: "desc" },
      take: GUEST_SEARCH_LIMIT,
      select: { email: true, phone: true, name: true, tags: true, allergies: true, staffNotes: true },
    }),
    prisma.booking.findMany({
      where: { companyId, isWalkIn: false, createdAt: { gte: twoDaysAgo }, ...bookingWhere },
      orderBy: { createdAt: "desc" },
      take: GUEST_SEARCH_LIMIT,
      select: { customerName: true, customerEmail: true, customerPhone: true },
    }),
  ]);

  // One row per guest: by email, else phone, else name. Today's bookings first (freshest details).
  const byKey = new Map<string, GuestMatch>();
  const add = (m: Omit<GuestMatch, "key" | "visits" | "noShows" | "venues">) => {
    const key = norm(m.email) || digitsOf(m.phone) || norm(m.name);
    if (!key || byKey.has(key) || byKey.size >= GUEST_SEARCH_LIMIT) return;
    byKey.set(key, { ...m, key, visits: 0, noShows: 0, venues: [] });
  };
  for (const b of recent) add({ name: b.customerName, email: b.customerEmail, phone: b.customerPhone, tags: [], allergies: null, staffNotes: null });
  for (const c of customers) {
    const key = norm(c.email) || digitsOf(c.phone) || norm(c.name);
    const existing = byKey.get(key);
    if (existing) Object.assign(existing, { tags: c.tags, allergies: c.allergies, staffNotes: c.staffNotes });
    else add({ name: c.name, email: c.email, phone: c.phone, tags: c.tags, allergies: c.allergies, staffNotes: c.staffNotes });
  }
  const matches = [...byKey.values()];
  if (matches.length === 0) return [];

  // Visits, no-shows and venues, for just these guests.
  const emails = matches.map((m) => norm(m.email)).filter(Boolean);
  const phones = matches.filter((m) => !m.email && m.phone).map((m) => m.phone!);
  const history = await prisma.booking.findMany({
    where: {
      companyId,
      isWalkIn: false,
      OR: [
        ...(emails.length ? [{ customerEmail: { in: emails, mode: "insensitive" as const } }] : []),
        ...(phones.length ? [{ customerPhone: { in: phones } }] : []),
      ],
    },
    orderBy: { date: "desc" },
    take: 400,
    select: { customerEmail: true, customerPhone: true, status: true, venue: { select: { name: true } } },
  });
  for (const h of history) {
    const m = byKey.get(norm(h.customerEmail) || digitsOf(h.customerPhone));
    if (!m) continue;
    if (h.status === "COMPLETED" || h.status === "CONFIRMED") m.visits++;
    if (h.status === "NO_SHOW") m.noShows++;
    if (!m.venues.includes(h.venue.name)) m.venues.push(h.venue.name);
  }
  return matches;
}
