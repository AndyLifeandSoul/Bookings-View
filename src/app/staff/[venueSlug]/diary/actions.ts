"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { findTableConflicts } from "@/lib/staff/table-conflicts";
import { getDayWindow } from "@/lib/staff/get-day-window";
import { toMinutes, formatMinutes } from "@/lib/bookings/time";
import { formatBookingRef } from "@/lib/bookings/booking-reference";
import { logBookingEvent } from "@/lib/bookings/events";
import { clock } from "@/lib/time/clock";
import { canUseVenue } from "@/lib/staff/venue-access";
import { NAME_NEEDED, actorLabel } from "@/lib/staff/actor";
import { nightTime } from "@/lib/bookings/night-time";
import { withVenueDayLock } from "@/lib/bookings/venue-day-lock";

export interface MoveResult {
  ok: boolean;
  error?: string;
}

/**
 * Drag-drop reassignment: moves one booking's seat from one table to
 * another, leaving any other tables already assigned to the same booking
 * (a combined-table booking) untouched — dragging a booking card off Table
 * 3's row and onto Booth 1's row means "reseat this part of the booking",
 * not "collapse the whole booking onto one table". Called directly from
 * client-side drop handlers (not a <form> action, since there's no form
 * here — see diary-grid.tsx), so it returns a plain result object instead
 * of the ActionResult shape the rest of the app's Server Actions use.
 */
export async function moveBookingTable(params: {
  bookingId: string;
  /** Null when dragging a currently-unassigned booking onto a table for the first time — this then just adds a BookingTable row rather than moving one. */
  fromTableId: string | null;
  toTableId: string;
  venueId: string;
  venueSlug: string;
  /** Set when the block was dragged sideways: the new arrival time, keeping the same length. */
  newStartTime?: string;
  /** Who is moving it, asked on a shared venue login (audit S4). */
  actedBy?: string;
}): Promise<MoveResult> {
  const { bookingId, fromTableId, toTableId, venueId, venueSlug, newStartTime } = params;
  if (fromTableId === toTableId && !newStartTime) return { ok: true };

  const session = await getCurrentStaffSession();
  if (!session) return { ok: false, error: "Not signed in." };
  if (session.role === "STAFF" && !(await canUseVenue(session, venueId))) {
    return { ok: false, error: "That booking doesn't belong to your venue." };
  }
  const actor = actorLabel(session, params.actedBy);
  if (!actor) return { ok: false, error: NAME_NEEDED };

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, venueId },
    select: { date: true, startTime: true, endTime: true, bookingTables: { select: { tableId: true } } },
  });
  if (!booking) return { ok: false, error: "Booking not found for this venue." };

  const toTable = await prisma.table.findFirst({ where: { id: toTableId, venueId }, select: { id: true, label: true } });
  if (!toTable) return { ok: false, error: "Target table doesn't belong to this venue." };

  let startTime = booking.startTime;
  let endTime = booking.endTime;
  if (newStartTime && /^\d{2}:\d{2}$/.test(newStartTime)) {
    // The diary already sends 24:30 for half past midnight; 00:30 would be
    // that morning, so it's read as the same night too (audit D2).
    const length = toMinutes(booking.endTime) - toMinutes(booking.startTime);
    startTime = nightTime(newStartTime);
    endTime = formatMinutes(toMinutes(startTime) + (length > 0 ? length : length + 1440));
  }
  // Every table the booking will sit on after the move, checked at the (possibly new) time.
  const tablesAfter = [...new Set([...booking.bookingTables.map((t) => t.tableId).filter((t) => t !== fromTableId), toTableId])];
  // Check and move under the venue's lock for that night (audit D3).
  const clash = await withVenueDayLock(venueId, booking.date, async (tx) => {
    const conflicts = await findTableConflicts(
      { venueId, date: booking.date, startTime, endTime, tableIds: tablesAfter, excludeBookingId: bookingId },
      tx,
    );
    if (conflicts.length > 0) {
      const c = conflicts[0];
      return `${c.tableLabel} is already booked ${clock(c.startTime)}-${clock(c.endTime)} (${c.customerName}).`;
    }
    if (fromTableId && fromTableId !== toTableId) await tx.bookingTable.deleteMany({ where: { bookingId, tableId: fromTableId } });
    if (fromTableId !== toTableId && !booking.bookingTables.some((t) => t.tableId === toTableId)) {
      await tx.bookingTable.create({ data: { bookingId, tableId: toTableId } });
    }
    if (startTime !== booking.startTime) await tx.booking.update({ where: { id: bookingId }, data: { startTime, endTime } });
    return null;
  });
  if (clash) return { ok: false, error: clash };
  await logBookingEvent({
    bookingId,
    actor,
    kind: "moved",
    detail: [fromTableId !== toTableId ? `moved to ${toTable.label}` : null, startTime !== booking.startTime ? `time changed to ${clock(startTime)} to ${clock(endTime)}` : null]
      .filter(Boolean)
      .join(", ")
      .replace(/^./, (c) => c.toUpperCase()),
  });

  revalidatePath(`/staff/${venueSlug}/diary`);
  return { ok: true };
}

export interface WalkInResult {
  ok: boolean;
  error?: string;
  bookingId?: string;
}

/**
 * "Add walk-in" from the diary — a table blocker for someone who's arrived
 * without a booking, not a real customer record. Staff pick a party size,
 * one or more tables (a walk-in bigger than any single table — e.g. 10
 * people — just gets several bookingTables rows, same as any other
 * multi-table booking), and a booking type; everything else is filled in
 * automatically — customerName "Walk in", startTime "now", status
 * CONFIRMED, source PHONE, isWalkIn true (see that field's doc comment for
 * why it's excluded from Customers/marketing). checkedInAt is set
 * immediately since a walk-in is by definition already at the table.
 *
 * endTime defaults to the chosen booking type's minDurationMinutes out from
 * startTime — a walk-in's actual length of stay isn't known up front, so
 * this just needs to be "long enough to block the table until someone
 * checks them out", not an accurate estimate. The exception is a
 * runsUntilClose type (e.g. Quiz Night), which still runs to the venue's
 * closing time for the day, same as a normal booking of that type would.
 * Checking the booking out (booking details page) frees the table
 * immediately regardless of this endTime — see Booking.checkedOutAt.
 *
 * startTime comes from the *client's* clock rather than the server's — this
 * app stores every time as a plain "HH:mm" venue-local string with no
 * timezone conversion anywhere (see Venue.timezone's doc comment), and
 * unlike a booking's date, there's no existing server-side "what time is it
 * right now, venue-local" helper to reuse. Staff adding a walk-in are
 * physically at the venue, so their browser's clock already reads
 * venue-local time — trusting it here avoids a server-timezone (UTC vs.
 * BST) bug for a value that only ever labels a table-blocker's start time.
 */
export async function createWalkIn(params: {
  venueId: string;
  venueSlug: string;
  /** "YYYY-MM-DD", the diary date this walk-in is being added from. */
  date: string;
  partySize: number;
  tableIds: string[];
  bookingTypeId: string;
  /** "HH:mm", the client's current local time — see this function's doc comment. */
  startTime: string;
  /** Who added it, asked on a shared venue login (audit S4). */
  actedBy?: string;
}): Promise<WalkInResult> {
  const { venueId, venueSlug, date: dateStr, partySize, tableIds, bookingTypeId } = params;

  const session = await getCurrentStaffSession();
  if (!session) return { ok: false, error: "Not signed in." };
  if (session.role === "STAFF" && !(await canUseVenue(session, venueId))) {
    return { ok: false, error: "That venue isn't yours." };
  }
  const actor = actorLabel(session, params.actedBy);
  if (!actor) return { ok: false, error: NAME_NEEDED };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return { ok: false, error: "Invalid date." };
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  if (!/^\d{1,2}:\d{2}$/.test(params.startTime)) return { ok: false, error: "Invalid start time." };
  // A walk-in at 00:30 on Friday night's diary is stored 24:30 (audit D2).
  const startTime = nightTime(params.startTime);
  if (!Number.isInteger(partySize) || partySize < 1) return { ok: false, error: "Party size must be at least 1." };
  if (tableIds.length === 0) return { ok: false, error: "Pick at least one table." };

  const [venue, bookingType, tables] = await Promise.all([
    prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, bookingCode: true } }),
    prisma.bookingType.findFirst({
      where: { id: bookingTypeId, venueId },
      select: { id: true, minDurationMinutes: true, runsUntilClose: true },
    }),
    prisma.table.findMany({ where: { id: { in: tableIds }, venueId }, select: { id: true } }),
  ]);
  if (!venue) return { ok: false, error: "Unknown venue." };
  if (!bookingType) return { ok: false, error: "Pick a booking type." };
  if (tables.length !== tableIds.length) return { ok: false, error: "One or more tables don't belong to this venue." };

  const startMinutes = toMinutes(startTime);
  let endMinutes: number;
  if (bookingType.runsUntilClose) {
    const window = await getDayWindow(venueId, date);
    endMinutes = !window.closed && window.endMinutes > startMinutes ? window.endMinutes : startMinutes + 120;
  } else {
    endMinutes = startMinutes + bookingType.minDurationMinutes;
  }
  const endTime = formatMinutes(endMinutes);

  const booking = await withVenueDayLock(venueId, date, async (tx) => {
    const conflicts = await findTableConflicts({ venueId, date, startTime, endTime, tableIds }, tx);
    if (conflicts.length > 0) {
      const c = conflicts[0];
      return { error: `${c.tableLabel} is already booked ${clock(c.startTime)}-${clock(c.endTime)} (${c.customerName}).` };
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
        customerName: "Walk in",
        isWalkIn: true,
        checkedInAt: new Date(),
        bookingTables: { create: tableIds.map((tableId) => ({ tableId })) },
      },
    });
  });

  if ("error" in booking) return { ok: false, error: booking.error };
  await logBookingEvent({ bookingId: booking.id, actor, kind: "created", detail: `Walk-in for ${partySize} added at ${clock(startTime)}` });

  revalidatePath(`/staff/${venueSlug}/diary`);
  return { ok: true, bookingId: booking.id };
}
