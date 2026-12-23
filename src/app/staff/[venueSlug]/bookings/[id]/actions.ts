"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { findTableConflicts } from "@/lib/staff/table-conflicts";
import { sendVenueMail } from "@/lib/email/send";
import { renderVenueEmail, type VenueBrand } from "@/lib/email/templates";
import { logOutboundEmail } from "@/lib/email/log-message";
import type { ActionResult } from "@/components/action-form";
import type { BookingStatus, PaymentPurpose } from "@/generated/prisma";
import { createPaymentIntentViaCustomerApp } from "@/lib/payments/remote-intent";
import { isPaymentAccountCode, type PaymentAccountCode } from "@/lib/payments/types";
import { getCustomerAppUrl } from "@/lib/pre-order/links";
import { validateAndPricePreOrder, InvalidPreOrderError, type PreOrderLineInput, type PreOrderModifierInput } from "@/lib/pre-order/validate";
import { toMinutes, formatMinutes } from "@/lib/bookings/time";
import { customerIdentity, setCustomerProfile, setStaffNotes } from "@/lib/admin/customer-record";
import { tagsFromForm } from "@/lib/admin/guest-tags";
import { resolveVenueLogoUrl } from "@/lib/venues/logo";
import { logBookingEvent } from "@/lib/bookings/events";
import { isOccasion, occasionLabel } from "@/lib/bookings/occasions";
import { bookingMoneyAction } from "@/lib/payments/remote-money";
import { guestEmailsHandledElsewhere } from "@/lib/email/other-system";
import { sendStaffConfirmation } from "@/lib/email/send-booking-confirmation";
import { sendCancellationEmail } from "@/lib/email/send-cancellation";
import { sendBookingUpdateEmail } from "@/lib/email/send-booking-update";
import { clock } from "@/lib/time/clock";
import { canUseVenue } from "@/lib/staff/venue-access";
import { ACTED_BY_FIELD, NAME_NEEDED, actorLabel } from "@/lib/staff/actor";
import { nightRange } from "@/lib/bookings/night-time";
import { withVenueDayLock } from "@/lib/bookings/venue-day-lock";


function poundsLabel(pence: number): string {
  return `£${(pence / 100).toFixed(2).replace(/\.00$/, "")}`;
}


const STATUSES: BookingStatus[] = ["ENQUIRY", "PENDING_PAYMENT", "CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"];

const PAYMENT_PURPOSES: PaymentPurpose[] = ["DEPOSIT", "BALANCE", "FULL"];

/**
 * Same "trust nothing but the session" shape as requireAdminSession, but for
 * staff - every action here is its own reachable POST endpoint, and a STAFF
 * session must never be able to touch a booking outside its own venue
 * (checked again per-action below, not just by whatever page rendered the
 * form) while OWNER/MANAGER can touch any venue's booking.
 */
async function requireVenueAccess(
  venueId: string,
  /** Pass the form for anything that changes a booking: a venue login must then say who they are (see actor.ts). */
  formData?: FormData,
): Promise<{ staffUserId: string; actor: string } | { error: string }> {
  const session = await getCurrentStaffSession();
  if (!session) return { error: "Not signed in." };
  if (!(await canUseVenue(session, venueId))) {
    return { error: "That booking doesn't belong to your venue." };
  }
  const actor = formData ? actorLabel(session, formData.get(ACTED_BY_FIELD)) : session.name;
  if (!actor) return { error: NAME_NEEDED };
  return { staffUserId: session.staffUserId, actor };
}

export async function updateBookingDetails(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const before = await prisma.booking.findFirst({
    where: { id, venueId },
    select: {
      id: true,
      date: true,
      startTime: true,
      endTime: true,
      partySize: true,
      status: true,
      customerName: true,
      occasion: true,
      dietaryNotes: true,
      bookingTables: { select: { tableId: true } },
    },
  });
  if (!before) return { error: "Booking not found for this venue." };

  const customerName = String(formData.get("customerName") ?? "").trim();
  if (!customerName) return { error: "Customer name is required." };
  const customerEmailRaw = String(formData.get("customerEmail") ?? "").trim();
  if (customerEmailRaw && !customerEmailRaw.includes("@")) return { error: "Email doesn't look valid." };
  const customerEmail = customerEmailRaw || null;
  const customerPhone = String(formData.get("customerPhone") ?? "").trim() || null;
  if (!customerEmail && !customerPhone) return { error: "Enter at least one of email or phone." };
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const staffNotes = String(formData.get("staffNotes") ?? "").trim() || null;
  const dietaryNotes = String(formData.get("dietaryNotes") ?? "").trim() || null;
  const occasionRaw = String(formData.get("occasion") ?? "").trim();
  const occasion = occasionRaw && isOccasion(occasionRaw) ? occasionRaw : null;

  const partySizeRaw = Number(formData.get("partySize"));
  if (!Number.isFinite(partySizeRaw) || partySizeRaw < 1) {
    return { error: "Party size must be at least 1." };
  }
  const partySize = Math.trunc(partySizeRaw);

  const statusRaw = String(formData.get("status") ?? "");
  if (!STATUSES.includes(statusRaw as BookingStatus)) return { error: `Invalid status: "${statusRaw}"` };
  const status = statusRaw as BookingStatus;

  // Date and times are optional fields on the form (older pages don't send them).
  const dateStr = String(formData.get("date") ?? "").trim();
  const startRaw = String(formData.get("startTime") ?? "").trim() || before.startTime;
  const endRaw = String(formData.get("endTime") ?? "").trim() || before.endTime;
  if (!/^\d{1,2}:\d{2}$/.test(startRaw) || !/^\d{1,2}:\d{2}$/.test(endRaw)) return { error: "Pick a valid arrival and leaving time." };
  // 00:30 picked for Friday is Friday night (24:30), not Friday morning (audit D2).
  const { startTime, endTime } = nightRange(startRaw, endRaw);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00.000Z`) : before.date;
  const moved = date.getTime() !== before.date.getTime() || startTime !== before.startTime || endTime !== before.endTime;

  const actor = access.actor;
  // Turning an enquiry into a booking here counts the same as Confirm on
  // the enquiry: the guest is emailed their confirmation.
  const confirmingEnquiry = before.status === "ENQUIRY" && status === "CONFIRMED";
  // The table check and the save happen under the venue's lock for that
  // night, so an online booking can't take the table in between (audit D3).
  const clash = await withVenueDayLock(venueId, date, async (tx) => {
    if (moved && before.bookingTables.length > 0 && status !== "CANCELLED") {
      const conflicts = await findTableConflicts(
        { venueId, date, startTime, endTime, tableIds: before.bookingTables.map((t) => t.tableId), excludeBookingId: id },
        tx,
      );
      if (conflicts.length > 0) {
        const names = [...new Set(conflicts.map((c) => `${c.tableLabel} (${c.customerName}, ${clock(c.startTime)}-${clock(c.endTime)})`))];
        return `Its table is taken at the new time: ${names.join(", ")}. Change the table first, or pick another time.`;
      }
    }
    await tx.booking.update({
      where: { id },
    data: {
      customerName,
      customerEmail,
      customerPhone,
      notes,
      staffNotes,
      dietaryNotes,
      occasion,
      partySize,
      status,
      date,
      startTime,
      endTime,
      ...(status === "CANCELLED" && before.status !== "CANCELLED" ? { cancelledAt: new Date(), cancelledBy: actor } : {}),
      ...(confirmingEnquiry ? { enquiryStage: "WON" as const } : {}),
    },
    });
    return null;
  });
  if (clash) return { error: clash };

  const changes: string[] = [];
  if (moved) changes.push(`moved to ${date.toISOString().slice(0, 10)} ${clock(startTime)} to ${clock(endTime)}`);
  if (partySize !== before.partySize) changes.push(`guests ${before.partySize} to ${partySize}`);
  if (status !== before.status) changes.push(`status ${before.status.toLowerCase().replace("_", " ")} to ${status.toLowerCase().replace("_", " ")}`);
  if (occasion !== before.occasion) changes.push(occasion ? `occasion ${occasionLabel(occasion)}` : "occasion removed");
  if (dietaryNotes !== before.dietaryNotes) changes.push("allergies updated");
  if (customerName !== before.customerName) changes.push("name updated");
  await logBookingEvent({ bookingId: id, actor, kind: "edited", detail: changes.length > 0 ? `Changed: ${changes.join(", ")}` : "Details saved" });

  let emailProblem: string | null = null;
  if (status === "CANCELLED" && before.status !== "CANCELLED" && customerEmail) {
    const sent = await sendCancellationEmail(id, { wasEnquiry: before.status === "ENQUIRY" });
    if (sent === "failed") emailProblem = "Saved and cancelled, but the cancellation email didn't send.";
  }
  // A confirmed booking moved to another date or time, or with a different
  // party size: the guest gets the new details, unless staff unticked
  // "Email the guest the new details" (a quiet fix).
  const guestFacingChange = moved || partySize !== before.partySize;
  if (guestFacingChange && before.status === "CONFIRMED" && status === "CONFIRMED" && customerEmail && formData.get("emailGuest") === "on") {
    const sent = await sendBookingUpdateEmail(id);
    if (sent === "failed") emailProblem = "Saved, but the email with the new details didn't send. Try Email confirmation above.";
  }
  if (confirmingEnquiry) {
    await logBookingEvent({ bookingId: id, actor, kind: "confirmed", detail: "Enquiry confirmed as a booking" });
    const sent = customerEmail ? await sendStaffConfirmation(id) : "skipped";
    if (sent === "failed") emailProblem = "Saved and confirmed, but the confirmation email didn't send. Try Email confirmation above.";
  }

  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}`);
  if (emailProblem) return { error: emailProblem };
}

/** Sends (or resends) the booking confirmation to the guest, e.g. when they say it never arrived. */
export async function emailConfirmation(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;
  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { status: true, customerEmail: true, venue: { select: { email: true } } } });
  if (!booking) return { error: "Booking not found for this venue." };
  if (booking.status !== "CONFIRMED") return { error: "Only confirmed bookings get a confirmation email." };
  if (!booking.customerEmail) return { error: "This booking has no email address. Add one under Details first." };
  if (!booking.venue.email) return { error: "The venue has no email address to send from. Add one in Venue details." };
  const sent = await sendStaffConfirmation(id);
  if (sent !== "sent") return { error: "The email didn't send. Try again in a minute." };
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "message", detail: `Confirmation emailed to ${booking.customerEmail}` });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/**
 * Refunds some or all of what a booking has paid, through the customer app
 * (which holds the Dojo keys). amountPounds blank = refund everything left.
 */
export async function refundBookingAction(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;
  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };

  const amountRaw = String(formData.get("amountPounds") ?? "").trim();
  const amountPence = amountRaw ? Math.round(Number(amountRaw) * 100) : undefined;
  if (amountRaw && !(amountPence! > 0)) return { error: "Enter an amount in pounds, or leave it blank to refund everything." };
  const reason = String(formData.get("reason") ?? "").trim() || "Refunded by staff";

  const result = await bookingMoneyAction(id, { action: "refund", actor: access.actor, amountPence, reason });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  if ("error" in result) return { error: result.error };
}

/** Charges the card-guarantee fee to the guest's saved card (no-show or late cancel). Once only. */
export async function chargeNoShowFeeAction(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;
  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };
  const result = await bookingMoneyAction(id, { action: "charge_no_show", actor: access.actor });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  if ("error" in result) return { error: result.error };
}

/**
 * Cancels from the booking screen in one step: optional full refund,
 * optional cancellation email to the guest, logged in the history.
 */
export async function cancelBookingAction(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;
  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: { id: true, status: true, customerName: true, customerEmail: true, bookingRef: true, date: true, startTime: true, partySize: true, cardHoldSetupIntentId: true, venue: { select: { name: true, email: true, logoUrl: true, logoImageType: true, brandColorHex: true, address: true, phone: true, slug: true } } },
  });
  if (!booking) return { error: "Booking not found for this venue." };
  if (booking.status === "CANCELLED") return { error: "This booking is already cancelled." };

  const actor = access.actor;
  const reason = String(formData.get("reason") ?? "").trim() || null;
  const refund = formData.get("refund") === "on";
  const notify = formData.get("notify") === "on";

  await prisma.booking.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: actor, cancellationReason: reason } });
  let refundNote = "";
  if (refund) {
    const result = await bookingMoneyAction(id, { action: "refund", actor, reason: reason ?? "Cancelled by the venue" });
    if ("error" in result) refundNote = ` Refund failed: ${result.error}`;
    else refundNote = result.refundedPence ? ` Refunded ${poundsLabel(result.refundedPence)}.` : "";
  }
  if (booking.cardHoldSetupIntentId) await bookingMoneyAction(id, { action: "release_hold", actor });
  await logBookingEvent({ bookingId: id, actor, kind: "cancelled", detail: `Cancelled by staff${reason ? `: ${reason}` : ""}.${refundNote}`.trim() });

  let emailNote = "";
  if (notify && booking.customerEmail) {
    const sent = await sendCancellationEmail(id, { reason, refunded: refund && !refundNote.includes("failed"), wasEnquiry: booking.status === "ENQUIRY" });
    if (sent === "failed") emailNote = " The cancellation email didn't send.";
  }

  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/diary`);
  if (refundNote.includes("failed")) return { error: `Cancelled, but the refund didn't go through.${refundNote}${emailNote}` };
  if (emailNote) return { error: `Cancelled.${emailNote} Reply to the guest from Messages instead.` };
}

/**
 * Staff notes about the *customer* (Customer.staffNotes), not the booking -
 * a persistent note that follows this person across every future booking
 * ("regular, prefers the window table", "requested a high chair last
 * time"). Keyed on the booking's email/phone identity (see
 * customer-record.ts), and edited here from the booking details page
 * because that's where staff are looking at the person; the Customer row is
 * created on the spot if the reconciliation cron hasn't made one yet. A
 * booking with neither email nor phone has no customer identity to hang a
 * note on, so the editor isn't shown for it and this guards against being
 * called anyway.
 */
export async function updateCustomerNotes(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: { companyId: true, customerName: true, customerEmail: true, customerPhone: true, customerId: true, date: true },
  });
  if (!booking) return { error: "Booking not found for this venue." };

  const identity = customerIdentity(booking.customerEmail, booking.customerPhone, booking.customerId, booking.companyId);
  if (!identity) return { error: "This booking has no email or phone, so there's no customer to attach a note to." };

  const notes = String(formData.get("staffNotes") ?? "");
  await setStaffNotes({ identity, bookingId: id, name: booking.customerName, seedBookingDate: booking.date, notes });

  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "notes", detail: "Guest notes updated" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/** Tags, allergies and private notes for the guest, kept across all their bookings (Customer row). */
export async function updateGuestProfile(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;
  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { companyId: true, customerName: true, customerEmail: true, customerPhone: true, customerId: true, date: true } });
  if (!booking) return { error: "Booking not found for this venue." };
  const identity = customerIdentity(booking.customerEmail, booking.customerPhone, booking.customerId, booking.companyId);
  if (!identity) return { error: "This booking has no email or phone, so there's no guest record to save to." };
  await setCustomerProfile({
    identity,
    bookingId: id,
    name: booking.customerName,
    seedBookingDate: booking.date,
    tags: tagsFromForm(formData),
    allergies: String(formData.get("allergies") ?? "").slice(0, 300),
    notes: String(formData.get("staffNotes") ?? "").slice(0, 2000),
  });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "guest", detail: "Guest profile updated" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

export async function reassignTables(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: { id: true, date: true, startTime: true, endTime: true },
  });
  if (!booking) return { error: "Booking not found for this venue." };

  const tableIds = formData.getAll("tableIds").map(String).filter(Boolean);
  if (tableIds.length > 0) {
    const validTables = await prisma.table.count({ where: { id: { in: tableIds }, venueId } });
    if (validTables !== tableIds.length) return { error: "One or more selected tables don't belong to this venue." };

  }

  const clash = await withVenueDayLock(venueId, booking.date, async (tx) => {
    if (tableIds.length > 0) {
      const conflicts = await findTableConflicts(
        { venueId, date: booking.date, startTime: booking.startTime, endTime: booking.endTime, tableIds, excludeBookingId: id },
        tx,
      );
      if (conflicts.length > 0) {
        const names = [...new Set(conflicts.map((c) => `${c.tableLabel} (${c.customerName}, ${clock(c.startTime)}-${clock(c.endTime)})`))];
        return `Can't assign, already booked at this time: ${names.join(", ")}.`;
      }
    }
    await tx.bookingTable.deleteMany({ where: { bookingId: id } });
    if (tableIds.length > 0) await tx.bookingTable.createMany({ data: tableIds.map((tableId) => ({ bookingId: id, tableId })) });
    return null;
  });
  if (clash) return { error: clash };
  const labels = tableIds.length > 0 ? (await prisma.table.findMany({ where: { id: { in: tableIds } }, select: { label: true } })).map((t) => t.label) : [];
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "tables", detail: labels.length > 0 ? `Tables set to ${labels.join(" + ")}` : "Tables cleared" });

  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/**
 * Sends a reply as the venue's mailbox (Venue.email) via sendVenueMail (SMTP,
 * with a Graph fallback) and logs it
 * as an OUTBOUND Message either way - even when Graph isn't configured or
 * the send fails, so staff always have a record of what they meant to say,
 * with the send failure surfaced as the action's error rather than losing
 * the message text. read defaults to true for OUTBOUND (see Message.read's
 * doc comment), so this never shows up as something needing attention.
 */
export async function sendReply(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const body = String(formData.get("body") ?? "").trim();
  if (!body) return { error: "Message can't be empty." };

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: { id: true, customerEmail: true, bookingRef: true, venue: { select: { name: true, email: true } } },
  });
  if (!booking) return { error: "Booking not found for this venue." };

  const session = await getCurrentStaffSession();
  const subject = `Re: your booking${booking.bookingRef ? ` ${booking.bookingRef}` : ""} at ${booking.venue.name}`;

  let sendError: string | null = null;
  if (!booking.venue.email) {
    sendError = "This venue has no email address set (Settings → Venue Details), logged only, not sent.";
  } else if (!booking.customerEmail) {
    sendError = "This booking has no customer email on file, logged only, not sent.";
  } else {
    const result = await sendVenueMail({ bookingId: id, mailbox: booking.venue.email, to: booking.customerEmail, subject, text: body });
    if (!result.ok) sendError = `Logged, but sending failed: ${result.error}`;
  }

  await prisma.message.create({
    data: {
      bookingId: id,
      direction: "OUTBOUND",
      kind: "reply",
      subject,
      body,
      staffUserId: session?.staffUserId,
    },
  });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "message", detail: "Replied to the guest by email" });

  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  if (sendError) return { error: sendError };
}

/** Marks every unread inbound message on this booking read - called when staff open/action a booking from the Messages tab. */
export async function markMessagesRead(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId);
  if ("error" in access) return access;

  await prisma.message.updateMany({
    where: { bookingId: id, direction: "INBOUND", read: false, booking: { venueId } },
    data: { read: true },
  });

  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/messages`);
}

/**
 * Puts the guest's latest message back to unread, so it's flagged in
 * Messages for whoever is handling it. Goes back to Messages straight
 * away: staying on the booking would mark it read again.
 */
export async function markMessageUnread(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId);
  if ("error" in access) return access;

  const latest = await prisma.message.findFirst({
    where: { bookingId: id, direction: "INBOUND", booking: { venueId } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!latest) return { error: "There's no message from the guest to mark unread." };
  await prisma.message.update({ where: { id: latest.id }, data: { read: false } });
  revalidatePath(`/staff/${venueSlug}/messages`);
  revalidatePath("/admin/messages");
  redirect(`/staff/${venueSlug}/messages`);
}

/**
 * Marks a booking as arrived. Doesn't affect table-conflict/availability
 * checks at all (see Booking.checkedInAt's doc comment) - purely a record
 * of "they're here", so staff can see who's actually in at a glance.
 */
export async function checkInBooking(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };

  await prisma.booking.update({ where: { id }, data: { checkedInAt: new Date() } });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "checked_in", detail: "Checked in" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/diary`);
}

/**
 * Marks a booking's table as cleared - from this point on it's excluded
 * from every table-conflict/availability check regardless of how much of
 * its formally booked window remains, so it's immediately bookable again.
 * See Booking.checkedOutAt's doc comment.
 */
export async function checkOutBooking(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };

  // checkedInAt is deliberately left untouched (not cleared) - checking out
  // still implies they were checked in at some point, and "when did they
  // arrive" stays a useful fact after the table's freed up. Status moves to
  // COMPLETED at the same time (Andy's spec) so a checked-out booking reads
  // as finished everywhere status is shown (list view, All Bookings), not
  // just on the diary via checkedOutAt.
  await prisma.booking.update({ where: { id }, data: { checkedOutAt: new Date(), status: "COMPLETED" } });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "checked_out", detail: "Checked out, table freed" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/diary`);
  revalidatePath(`/staff/${venueSlug}/list`);
  revalidatePath("/admin/bookings");
}

/**
 * Undoes an accidental check-out, the table goes back to being occupied by
 * this booking for conflict-checking purposes. Also reverts the automatic
 * COMPLETED status checkOutBooking sets, back to CONFIRMED, symmetric with
 * that action: checking out only ever happens from an active booking, so
 * undoing it restores that active state rather than leaving it stuck on
 * COMPLETED.
 */
export async function undoCheckOut(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };

  await prisma.booking.update({ where: { id }, data: { checkedOutAt: null, status: "CONFIRMED" } });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "checked_out_undo", detail: "Check-out undone" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/diary`);
  revalidatePath(`/staff/${venueSlug}/list`);
  revalidatePath("/admin/bookings");
}

/**
 * Staff picking a menu + which of the venue's categories the customer
 * should see, per booking. Re-issuing (this booking already has an
 * unsubmitted invite) replaces it outright rather than editing in place -
 * a fresh token is simplest, and there's no link already sent out yet to
 * worry about invalidating since delivery is manual (staff copy/paste, see
 * Andy's decision - no automated email for now).
 *
 * categoryIds intentionally isn't required to be non-empty here: a venue
 * with no MenuCategory rows at all (Rumba's flat pizza-choice menu, see
 * MenuCategory's doc comment) has nothing to pick, and its items - having
 * no categoryId - show up on the portal regardless of this list. It's only
 * DV8-style categorised menus where an empty selection would actually hide
 * everything, and the UI for those always renders at least one checkbox to
 * pick from.
 */
export async function requestPreOrder(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: { id: true, preOrder: { select: { id: true } } },
  });
  if (!booking) return { error: "Booking not found for this venue." };
  if (booking.preOrder) return { error: "This booking already has a submitted pre-order." };

  const menuId = String(formData.get("menuId") ?? "");
  if (!menuId) return { error: "Choose a menu." };
  const menu = await prisma.menu.findFirst({ where: { id: menuId, venueId }, select: { id: true } });
  if (!menu) return { error: "That menu doesn't belong to this venue." };

  const categoryIds = formData.getAll("categoryIds").map(String).filter(Boolean);
  if (categoryIds.length > 0) {
    const validCount = await prisma.menuCategory.count({ where: { id: { in: categoryIds }, venueId } });
    if (validCount !== categoryIds.length) return { error: "One or more selected categories don't belong to this venue." };
  }

  const token = crypto.randomBytes(32).toString("base64url");

  await prisma.$transaction([
    // A booking can only ever have one invite (@unique bookingId) - clear
    // out an existing unsubmitted one first rather than relying on upsert,
    // since the token/categoryIds are being regenerated wholesale, not
    // merged.
    prisma.preOrderInvite.deleteMany({ where: { bookingId: id } }),
    prisma.preOrderInvite.create({ data: { bookingId: id, menuId, categoryIds, token } }),
  ]);

  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "pre_order", detail: "Pre-order requested from the guest" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/** Lets staff start over - pick a different menu/categories, or abandon the request entirely. Never touches a submitted invite (the transaction that marks it submitted and the one that would delete it can't race in a way that matters here, but the where-clause guards it regardless). */
export async function cancelPreOrderInvite(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };

  await prisma.preOrderInvite.deleteMany({ where: { bookingId: id, submittedAt: null } });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "pre_order", detail: "Pre-order request withdrawn" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/**
 * Staff-raised ad-hoc payment request against a booking: a Dojo hosted
 * checkout link for an arbitrary amount, for cases the automatic
 * deposit/pre-order-payment flow in lifeandsoul-bookings doesn't cover -
 * Andy's own examples: chasing an outstanding deposit, or any other
 * one-off charge. Creates the Dojo payment intent directly from this app
 * rather than round-tripping through lifeandsoul-bookings - see
 * lib/payments/*.ts's mirrored-file headers: the webhook handler is
 * generic across whichever app created the Payment row, so this is safe.
 * The resulting checkoutUrl is persisted on the Payment row itself
 * (ActionResult can't carry a success payload back to the client, see
 * action-form.tsx) so it can be shown/copied again from the Payments
 * section on this page after it refreshes.
 */
export async function requestPayment(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: {
      id: true,
      venueId: true,
      date: true,
      bookingRef: true,
      customerName: true,
      customerEmail: true,
      venue: {
        select: {
          slug: true,
          name: true,
          logoUrl: true,
          logoImageType: true,
          brandColorHex: true,
          address: true,
          phone: true,
          email: true,
          paymentAccount: { select: { id: true, code: true } },
        },
      },
    },
  });
  if (!booking) return { error: "Booking not found for this venue." };
  if (!booking.venue.paymentAccount) {
    return { error: `${booking.venue.name} isn't set up to take card payments yet. An owner can connect it in Settings, Payments.` };
  }
  if (!isPaymentAccountCode(booking.venue.paymentAccount.code)) {
    return { error: `${booking.venue.name}'s payment account code "${booking.venue.paymentAccount.code}" isn't recognised.` };
  }

  const amountPounds = Number(String(formData.get("amountPounds") ?? "").trim());
  if (!Number.isFinite(amountPounds) || amountPounds <= 0) {
    return { error: "Enter an amount greater than £0." };
  }
  const amountInPence = Math.round(amountPounds * 100);

  const purposeRaw = String(formData.get("purpose") ?? "");
  if (!PAYMENT_PURPOSES.includes(purposeRaw as PaymentPurpose)) return { error: "Choose what this payment is for." };
  const purpose = purposeRaw as PaymentPurpose;

  const description = String(formData.get("description") ?? "").trim() || null;

  const customerAppUrl = getCustomerAppUrl();

  try {
    const intent = await createPaymentIntentViaCustomerApp({
      accountCode: booking.venue.paymentAccount.code as PaymentAccountCode,
      amountInPence,
      reference: booking.id,
      description: description ?? `Payment request for ${booking.venue.name} booking`,
      customerEmail: booking.customerEmail ?? undefined,
      returnUrl: `${customerAppUrl}/payment-received?booking=${encodeURIComponent(venueSlug)}&ref=${encodeURIComponent(booking.id)}`,
      cancelUrl: `${customerAppUrl}/payment-cancelled?booking=${encodeURIComponent(venueSlug)}`,
    });

    await prisma.payment.create({
      data: {
        bookingId: booking.id,
        venueId: booking.venueId,
        bookingDate: booking.date,
        paymentAccountId: booking.venue.paymentAccount.id,
        purpose,
        captureMode: "AUTO",
        status: "CREATED",
        amountInPence,
        currency: "GBP",
        providerPaymentIntentId: intent.providerPaymentIntentId,
        checkoutUrl: intent.checkoutUrl ?? null,
        description,
      },
    });

    // Email the customer the payment link. Best-effort: sendVenueMail never
    // throws (returns ok:false), so a mail hiccup never fails the request,
    // which is already saved. The checkout URL is the whole point, so skip
    // the email if the provider didn't hand one back.
    if (booking.customerEmail && intent.checkoutUrl && !guestEmailsHandledElsewhere(booking.bookingRef)) {
      const brand: VenueBrand = {
        name: booking.venue.name,
        logoUrl: resolveVenueLogoUrl(booking.venue),
        brandColorHex: booking.venue.brandColorHex,
        address: booking.venue.address,
        phone: booking.venue.phone,
        email: booking.venue.email,
      };
      const amountDisplay = `£${(amountInPence / 100).toFixed(2)}`;
      const rendered = renderVenueEmail(brand, {
        heading: "A payment for your booking",
        intro: [
          `Hi ${booking.customerName},`,
          `${booking.venue.name} has requested a payment of ${amountDisplay}${
            description ? ` for ${description}` : ""
          }. You can pay securely using the button below.`,
        ],
        button: { label: `Pay ${amountDisplay} now`, url: intent.checkoutUrl },
        outro: ["If you've already paid or have any questions, just reply to this email."],
      });
      const subject = `Payment requested for your ${booking.venue.name} booking${
        booking.bookingRef ? ` (${booking.bookingRef})` : ""
      }`;
      const emailResult = booking.venue.email
        ? await sendVenueMail({ bookingId: booking.id, mailbox: booking.venue.email, to: booking.customerEmail, subject, text: rendered.text, html: rendered.html })
        : { ok: false as const };
      if (emailResult.ok) await logOutboundEmail(booking.id, subject, rendered.text, "payment");
    }
  } catch (err) {
    return { error: `Could not create the payment request: ${err instanceof Error ? err.message : String(err)}` };
  }

  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "payment", detail: `Payment of ${poundsLabel(amountInPence)} requested` });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/**
 * Quick-add: staff add extra pre-order items (with full modifier
 * customisation, e.g. DV8 Chips' Toppings/Chip Variety/Cheese steps) to a
 * booking that already has a submitted PreOrder - Andy's example: a table
 * booked and paid for 4, called back to add a 5th person's dishes. Goes
 * through the exact same validateAndPricePreOrder() the customer-facing
 * booking flow and the staff-invite token flow both use (mirrored from
 * lifeandsoul-bookings, see that file's header), so pricing and what's
 * actually orderable is decided in exactly one place, not a second
 * possibly-diverging copy of this logic - never trusting an id/quantity/
 * modifier choice typed into a form on its own.
 *
 * maxItemsPerPerson is deliberately not enforced here (passed as null
 * regardless of the menu's own setting): that cap is scoped to a whole
 * order (limit x partySize, see Menu.maxItemsPerPerson's doc comment),
 * and this call only ever validates the items being ADDED, not the
 * existing order plus the addition - applying it here would wrongly cap
 * an addition to a booking that's already near or at the whole-order
 * limit. Staff use their own judgement instead, same as they already do
 * everywhere else on this page (e.g. table assignment has no such cap
 * either).
 *
 * When the booking type requires payment up front for pre-orders
 * (BookingType.preOrderPaymentRequired, e.g. Rumba's bottomless brunch),
 * adding items also raises a BALANCE payment request for exactly the
 * price of what's being added - not a reconciliation against everything
 * already paid, just the cost of this addition, which is all Andy's own
 * example actually needs (charge for the 1 extra person, not re-total the
 * whole booking). For pay-on-the-day types (DV8), items are added with no
 * payment step, same as the original pre-order.
 *
 * If the items are added but the payment request can't be created (no
 * payment account configured, or the Dojo call fails), the items are kept
 * - a hungry table shouldn't lose its order over a payment API hiccup -
 * and the error tells staff to raise it manually via "Request a payment"
 * for the same amount instead.
 */
export async function addPreOrderItems(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: {
      id: true,
      venueId: true,
      date: true,
      partySize: true,
      customerEmail: true,
      bookingType: { select: { preOrderPaymentRequired: true } },
      venue: { select: { name: true, paymentAccount: { select: { id: true, code: true } } } },
      preOrder: { select: { id: true, menuId: true } },
    },
  });
  if (!booking) return { error: "Booking not found for this venue." };
  if (!booking.preOrder) return { error: "This booking doesn't have a submitted pre-order yet." };
  const preOrderId = booking.preOrder.id;
  const menuId = booking.preOrder.menuId;

  const guestLabel = String(formData.get("guestLabel") ?? "").trim() || null;

  // Parse "qty__<menuItemId>" quantities and, for whichever items have a
  // quantity > 0, gather any "mod__<menuItemId>__<groupId>" selections
  // into the shape validateAndPricePreOrder expects. Items left at 0 are
  // dropped entirely here, including whatever modifier values the browser
  // happened to default their (unused) selects to.
  const items: PreOrderLineInput[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("qty__")) continue;
    const quantity = Math.trunc(Number(value));
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    const menuItemId = key.slice("qty__".length);
    const modifiers: PreOrderModifierInput[] = [];
    const prefix = `mod__${menuItemId}__`;
    for (const [modKey, modValue] of formData.entries()) {
      if (!modKey.startsWith(prefix)) continue;
      const optionId = String(modValue ?? "");
      if (!optionId) continue;
      modifiers.push({ groupId: modKey.slice(prefix.length), optionId });
    }
    items.push({ menuItemId, quantity, modifiers });
  }
  if (items.length === 0) return { error: "Enter a quantity for at least one item." };

  let addedAmountInPence: number;
  let preparedLines: Awaited<ReturnType<typeof validateAndPricePreOrder>>["lines"];
  try {
    const prepared = await validateAndPricePreOrder({
      menuId,
      categoryIds: null,
      maxItemsPerPerson: null, // see this action's doc comment
      partySize: booking.partySize,
      items,
    });
    preparedLines = prepared.lines;
    addedAmountInPence = prepared.totalInPence;
  } catch (err) {
    if (err instanceof InvalidPreOrderError) return { error: err.message };
    throw err;
  }

  await prisma.$transaction(
    preparedLines.map((line) =>
      prisma.preOrderItem.create({
        data: {
          preOrderId,
          menuItemId: line.menuItemId,
          quantity: line.quantity,
          guestLabel,
          modifiers: {
            create: line.modifiers.map((modifier) => ({
              optionId: modifier.optionId,
              sequence: modifier.sequence,
              groupNameSnapshot: modifier.groupNameSnapshot,
              optionNameSnapshot: modifier.optionNameSnapshot,
              priceDeltaPenceSnapshot: modifier.priceDeltaPenceSnapshot,
            })),
          },
        },
      }),
    ),
  );

  if (!booking.bookingType.preOrderPaymentRequired) {
    revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
    return;
  }

  const addedAmountDisplay = `£${(addedAmountInPence / 100).toFixed(2)}`;

  if (!booking.venue.paymentAccount || !isPaymentAccountCode(booking.venue.paymentAccount.code)) {
    revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
    return {
      error: `Items were added, but ${booking.venue.name} isn't set up to take card payments, so no payment request could be raised automatically. Use "Request a payment" below for ${addedAmountDisplay}.`,
    };
  }

  const customerAppUrl = getCustomerAppUrl();
  const description = `Pre-order top-up${guestLabel ? ` for ${guestLabel}` : ""}`;

  try {
    const intent = await createPaymentIntentViaCustomerApp({
      accountCode: booking.venue.paymentAccount.code as PaymentAccountCode,
      amountInPence: addedAmountInPence,
      reference: booking.id,
      description,
      customerEmail: booking.customerEmail ?? undefined,
      returnUrl: `${customerAppUrl}/payment-received?booking=${encodeURIComponent(venueSlug)}&ref=${encodeURIComponent(booking.id)}`,
      cancelUrl: `${customerAppUrl}/payment-cancelled?booking=${encodeURIComponent(venueSlug)}`,
    });

    await prisma.payment.create({
      data: {
        bookingId: booking.id,
        venueId: booking.venueId,
        bookingDate: booking.date,
        paymentAccountId: booking.venue.paymentAccount.id,
        purpose: "BALANCE",
        captureMode: "AUTO",
        status: "CREATED",
        amountInPence: addedAmountInPence,
        currency: "GBP",
        providerPaymentIntentId: intent.providerPaymentIntentId,
        checkoutUrl: intent.checkoutUrl ?? null,
        description,
      },
    });
  } catch (err) {
    revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
    return {
      error: `Items were added, but the payment request could not be created (${err instanceof Error ? err.message : String(err)}). Use "Request a payment" below for ${addedAmountDisplay}.`,
    };
  }

  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "pre_order", detail: "Pre-order items added" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
}

/**
 * One-click "they didn't turn up" action, Andy's spec (parity review
 * section 14): a dedicated button rather than making staff dig into the
 * Status dropdown for this. Doesn't touch checkedInAt/checkedOutAt - a
 * no-show by definition never arrived, so those stay null; if staff mis-
 * click this on someone who did check in, they can still fix it via the
 * ordinary status control.
 */
export async function markNoShow(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const booking = await prisma.booking.findFirst({ where: { id, venueId }, select: { id: true } });
  if (!booking) return { error: "Booking not found for this venue." };

  await prisma.booking.update({ where: { id }, data: { status: "NO_SHOW" } });
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "no_show", detail: "Marked as a no-show" });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/diary`);
  revalidatePath(`/staff/${venueSlug}/list`);
  revalidatePath("/admin/bookings");
}

const RUNNING_LATE_MINUTES = [5, 10, 15] as const;

/**
 * One-click "push this booking back by N minutes" action, Andy's spec
 * (parity review section 14, matching DesignMyNight's Running late +5/+10/
 * +15 buttons). Shifts both startTime and endTime by the same amount so
 * the booking's duration is unchanged, then re-checks the currently
 * assigned tables for conflicts at the new window the same way
 * reassignTables does - a shift is still a time change, and two bookings on
 * the same table are exactly what that check exists to prevent. Uses
 * toMinutes/formatMinutes (see lib/bookings/time.ts) rather than a plain
 * Date, since Booking.endTime can already read past "24:00" for an
 * overnight booking and this has to preserve that convention when it adds
 * to it.
 */
export async function shiftBookingRunningLate(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const venueId = String(formData.get("venueId") ?? "");
  const venueSlug = String(formData.get("venueSlug") ?? "");
  const access = await requireVenueAccess(venueId, formData);
  if ("error" in access) return access;

  const minutesRaw = Number(formData.get("minutes"));
  if (!RUNNING_LATE_MINUTES.includes(minutesRaw as (typeof RUNNING_LATE_MINUTES)[number])) {
    return { error: "Invalid running-late amount." };
  }

  const booking = await prisma.booking.findFirst({
    where: { id, venueId },
    select: {
      id: true,
      date: true,
      startTime: true,
      endTime: true,
      status: true,
      bookingTables: { select: { tableId: true } },
    },
  });
  if (!booking) return { error: "Booking not found for this venue." };
  if (booking.status === "CANCELLED" || booking.status === "COMPLETED" || booking.status === "NO_SHOW") {
    return { error: "Can't push back a cancelled, completed or no-show booking." };
  }

  const newStartTime = formatMinutes(toMinutes(booking.startTime) + minutesRaw);
  const newEndTime = formatMinutes(toMinutes(booking.endTime) + minutesRaw);

  const tableIds = booking.bookingTables.map((bt) => bt.tableId);
  const clash = await withVenueDayLock(venueId, booking.date, async (tx) => {
    if (tableIds.length > 0) {
      const conflicts = await findTableConflicts(
        { venueId, date: booking.date, startTime: newStartTime, endTime: newEndTime, tableIds, excludeBookingId: id },
        tx,
      );
      if (conflicts.length > 0) {
        const names = [...new Set(conflicts.map((c) => `${c.tableLabel} (${c.customerName}, ${clock(c.startTime)}-${clock(c.endTime)})`))];
        return `Can't push back ${minutesRaw} minutes, already booked at that time: ${names.join(", ")}.`;
      }
    }
    await tx.booking.update({ where: { id }, data: { startTime: newStartTime, endTime: newEndTime } });
    return null;
  });
  if (clash) return { error: clash };
  await logBookingEvent({ bookingId: id, actor: access.actor, kind: "running_late", detail: `Running late: moved to ${clock(newStartTime)} to ${clock(newEndTime)}` });
  revalidatePath(`/staff/${venueSlug}/bookings/${id}`);
  revalidatePath(`/staff/${venueSlug}/diary`);
  revalidatePath(`/staff/${venueSlug}/list`);
}

