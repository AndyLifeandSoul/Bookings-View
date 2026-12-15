"use server";

import { clock } from "@/lib/time/clock";
import { nightTime } from "@/lib/bookings/night-time";
import { formatMinutes, toMinutes } from "@/lib/bookings/time";
import { actorLabel } from "@/lib/staff/actor";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { formatBookingRef } from "@/lib/bookings/booking-reference";
import type { ActionResult } from "@/components/action-form";
import { sendBookingConfirmationEmail } from "@/lib/email/send-booking-confirmation";
import { logBookingEvent } from "@/lib/bookings/events";
import { isOccasion } from "@/lib/bookings/occasions";
import { canUseVenue } from "@/lib/staff/venue-access";
import { linkBookingToGuest } from "@/lib/customers/link";

async function requireVenueAccess(venueId: string): Promise<{ ok: true } | { error: string }> {
  const session = await getCurrentStaffSession();
  if (!session) return { error: "Not signed in." };
  if (session.role === "STAFF" && !(await canUseVenue(session, venueId))) {
    return { error: "That venue isn't yours." };
  }
  return { ok: true };
}

/**
 * Manual "Add enquiry" - a phoned-in or in-person enquiry staff log
 * directly. Unlike Add booking, every field here is required (per Andy's
 * spec): name, email, phone, booking type, date, time, who took it, and a
 * note of what was discussed - there's no "lighter" same-day version of an
 * enquiry the way there is for a confirmed booking, since an enquiry by
 * definition still needs staff to follow up. No table - enquiries skip
 * table assignment until staff convert one to a confirmed booking, same as
 * every other enquiry in the system (see create-booking.ts's isEnquiry
 * branch in the canonical repo).
 */
export async function createManualEnquiry(formData: FormData): Promise<ActionResult> {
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

  const startRaw = String(formData.get("startTime") ?? "").trim();
  if (!/^\d{1,2}:\d{2}$/.test(startRaw)) return { error: "A valid time is required." };
  const startTime = nightTime(startRaw);

  const bookingTypeId = String(formData.get("bookingTypeId") ?? "");
  const bookingType = await prisma.bookingType.findFirst({ where: { id: bookingTypeId, venueId } });
  if (!bookingType) return { error: "Pick a booking type." };

  const customerName = String(formData.get("customerName") ?? "").trim();
  if (!customerName) return { error: "Name is required." };
  const customerEmail = String(formData.get("customerEmail") ?? "").trim();
  if (!customerEmail || !customerEmail.includes("@")) return { error: "A valid email is required." };
  const customerPhone = String(formData.get("customerPhone") ?? "").trim();
  if (!customerPhone) return { error: "Phone is required." };
  const takenByStaffName = String(formData.get("takenByStaffName") ?? "").trim();
  if (!takenByStaffName) return { error: "Enter who took this enquiry." };
  const notes = String(formData.get("notes") ?? "").trim();
  if (!notes) return { error: "Add a note of what was discussed." };

  const occasionRaw = String(formData.get("occasion") ?? "").trim();
  const occasion = occasionRaw && isOccasion(occasionRaw) ? occasionRaw : null;
  const budgetRaw = String(formData.get("budgetPounds") ?? "").trim();
  const budgetPence = budgetRaw && Number(budgetRaw) > 0 ? Math.round(Number(budgetRaw) * 100) : null;

  const partySizeRaw = Number(formData.get("partySize"));
  if (!Number.isFinite(partySizeRaw) || partySizeRaw < 1) return { error: "Party size must be at least 1." };
  const partySize = Math.trunc(partySizeRaw);

  // An enquiry's end time isn't something the customer/staff negotiate up
  // front the way a confirmed booking's is - default to the booking type's
  // minimum duration, same starting assumption generateAvailableSlots uses
  // before a duration is actually chosen; it's revisable from the booking
  // details page once this is confirmed.
  // Past midnight stays past midnight (23:00 + 2h is 25:00), like the guest site.
  const endTime = formatMinutes(toMinutes(startTime) + bookingType.minDurationMinutes);

  const booking = await prisma.$transaction(async (tx) => {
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
        status: "ENQUIRY",
        source: "PHONE",
        customerName,
        customerEmail,
        customerPhone,
        notes,
        takenByStaffName,
        occasion,
        budgetPence,
        enquiryStage: "NEW",
        channel: "phone",
      },
    });
  });

  const session = await getCurrentStaffSession();
  await logBookingEvent({ bookingId: booking.id, actor: (session && actorLabel(session, takenByStaffName)) ?? takenByStaffName, kind: "created", detail: `Enquiry taken for ${partySize} at ${clock(startTime)}` });

  // File the booking against the guest's record (or start one). Never
  // throws; anything missed is picked up by the nightly job.
  await linkBookingToGuest(booking.id);

  // Send the branded "enquiry received" email and log it on the thread,
  // mirroring the customer widget. An enquiry always has an email (required
  // above), so this always sends.
  await sendBookingConfirmationEmail({
    venue,
    bookingId: booking.id,
    bookingRef: booking.bookingRef,
    customerName,
    customerEmail,
    date,
    startTime,
    partySize,
    bookingTypeName: bookingType.name,
    isEnquiry: true,
    manageToken: booking.manageToken,
  });

  redirect(`/staff/${venueSlug}/bookings/${booking.id}`);
}
