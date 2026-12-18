import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma";
import { sendVenueMail } from "./send";
import { renderVenueEmail, type VenueBrand } from "./templates";
import { buildManageBookingLink } from "@/lib/pre-order/links";
import { logOutboundEmail } from "./log-message";
import { resolveVenueLogoUrl } from "@/lib/venues/logo";
import { logBookingEvent } from "@/lib/bookings/events";
import { clock } from "@/lib/time/clock";
import { designMyNightIsOff } from "./other-system";

/**
 * The "your booking has moved to our new system" confirmation, for bookings
 * brought across from DesignMyNight before it's switched off (16 December
 * 2026). It gives each guest a confirmation from the venue's own mailbox,
 * so they have something from the new system to reply to when they want to
 * change their booking. Replies come back into BookMeIn because the subject
 * carries the booking reference (see the inbox poll).
 *
 * Sent once per booking: a booking event of kind MOVE_KIND records it, and
 * anything that already has one is skipped. Only upcoming bookings with an
 * email address are sent one: confirmed bookings get a confirmation, open
 * enquiries a "we've got your enquiry" version.
 *
 * A booking whose staff notes mention a deposit or payment (paid on
 * DesignMyNight, or in person) gets no "Manage your booking" button:
 * cancelling there couldn't refund money that BookMeIn never took, so those
 * guests reply to the email instead. Enquiries never get one.
 */
export const MOVE_KIND = "moved_confirmation";

/** Upcoming confirmed bookings at the venue that came from the old system and haven't had their new confirmation. */
export function moveCandidatesWhere(venueId: string, todayStr: string): Prisma.BookingWhereInput {
  return {
    venueId,
    date: { gte: new Date(`${todayStr}T00:00:00.000Z`) },
    status: { in: ["CONFIRMED", "ENQUIRY"] },
    isWalkIn: false,
    customerEmail: { not: null },
    OR: [
      { bookingRef: { startsWith: "DMN-", mode: "insensitive" } },
      { events: { some: { kind: "created", detail: { startsWith: "Imported from" } } } },
    ],
    NOT: { events: { some: { kind: MOVE_KIND } } },
  };
}

export function londonToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** "Deposit £25 paid in the old system" style lines the import writes into staff notes. */
function paidInOldSystem(staffNotes: string | null): string[] {
  if (!staffNotes) return [];
  return [...staffNotes.matchAll(/(Deposit|Pre-order total) £([\d.,]+) (?:paid )?in the old system/gi)].map((m) =>
    m[1].toLowerCase() === "deposit" ? `Deposit £${m[2]}` : `Pre-order £${m[2]}`,
  );
}

export type MoveSendResult = "sent" | "skipped" | "failed";

export async function sendMoveConfirmation(bookingId: string, actor: string): Promise<MoveSendResult> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      bookingRef: true,
      customerName: true,
      customerEmail: true,
      date: true,
      startTime: true,
      partySize: true,
      status: true,
      manageToken: true,
      staffNotes: true,
      bookingType: { select: { name: true } },
      events: { where: { kind: MOVE_KIND }, select: { id: true }, take: 1 },
      venue: { select: { slug: true, name: true, email: true, logoUrl: true, logoImageType: true, brandColorHex: true, address: true, phone: true } },
    },
  });
  if (!booking || (booking.status !== "CONFIRMED" && booking.status !== "ENQUIRY") || !booking.customerEmail || booking.events.length > 0) return "skipped";
  const { venue } = booking;
  if (!venue.email) return "failed";

  const rendered = renderMoveConfirmation(booking);
  const result = await sendVenueMail({ bookingId: booking.id, mailbox: venue.email, to: booking.customerEmail, subject: rendered.subject, text: rendered.text, html: rendered.html });
  if (!result.ok) {
    console.error(`[move-confirmation] ${booking.id} not sent: ${result.error}`);
    return "failed";
  }
  await logOutboundEmail(booking.id, rendered.subject, rendered.text, "moved_confirmation");
  await logBookingEvent({ bookingId: booking.id, actor, kind: MOVE_KIND, detail: `New confirmation emailed to ${booking.customerEmail} (moved from DesignMyNight)` });
  return "sent";
}

export function renderMoveConfirmation(booking: {
  /** ENQUIRY gets the enquiry wording; anything else the confirmation. */
  status?: string;
  bookingRef: string | null;
  customerName: string;
  date: Date;
  startTime: string;
  partySize: number;
  manageToken: string | null;
  staffNotes: string | null;
  bookingType: { name: string };
  venue: { slug: string; name: string; email: string | null; logoUrl: string | null; logoImageType: string | null; brandColorHex: string | null; address: string | null; phone: string | null };
}): { subject: string; text: string; html: string } {
  const { venue } = booking;
  const brand: VenueBrand = {
    name: venue.name,
    logoUrl: resolveVenueLogoUrl(venue),
    brandColorHex: venue.brandColorHex,
    address: venue.address,
    phone: venue.phone,
    email: venue.email,
  };
  const dateLabel = booking.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const paid = paidInOldSystem(booking.staffNotes);
  const first = booking.customerName.trim().split(/\s+/)[0] || booking.customerName;
  const details = [
    ...(booking.bookingRef ? [{ label: "Reference", value: booking.bookingRef }] : []),
    { label: "Date", value: dateLabel },
    { label: "Time", value: clock(booking.startTime) },
    { label: "Booking", value: booking.bookingType.name },
    { label: "Guests", value: String(booking.partySize) },
    ...paid.map((p) => ({ label: "Already paid", value: p })),
  ];
  const enquiry = booking.status === "ENQUIRY";
  const moneyMentioned = paid.length > 0 || /deposit|paid|payment/i.test(booking.staffNotes ?? "");
  const canManage = !enquiry && Boolean(booking.manageToken) && !moneyMentioned;
  const stillOpen = designMyNightIsOff() ? [] : ["You may still get emails from DesignMyNight until it closes on 16 December. After that, everything about your booking comes from us."];
  if (enquiry) {
    const r = renderVenueEmail(brand, {
      heading: "We've got your enquiry",
      intro: [
        `Hi ${first},`,
        `We've moved our bookings to a new system, and your enquiry for ${booking.bookingType.name.toLowerCase()} at ${venue.name} has come across with it. The team will be in touch about it as before.`,
        "Please keep this email, and reply to it with any questions or changes. It comes straight to the team.",
      ],
      details: details.filter((d) => d.label !== "Already paid"),
      outro: stillOpen,
    });
    return { subject: `Your enquiry at ${venue.name}${booking.bookingRef ? ` (${booking.bookingRef})` : ""}`, text: r.text, html: r.html };
  }
  const rendered = renderVenueEmail(brand, {
    heading: "Your booking is confirmed",
    intro: [
      `Hi ${first},`,
      `We've moved our bookings to a new system, and your booking at ${venue.name} has come across with it. Nothing changes for you: your booking is still confirmed, with the details below.`,
      "Please keep this email. It's now your confirmation, so reply to it if you need to change or cancel anything and it comes straight to the team.",
    ],
    details,
    ...(canManage ? { button: { label: "Manage your booking", url: buildManageBookingLink(booking.manageToken!) } } : {}),
    outro: [
      ...(paid.length ? ["What you paid when you booked is still held against this booking."] : []),
      ...stillOpen,
      `We look forward to seeing you at ${venue.name}.`,
    ],
  });
  const subject = `Your booking at ${venue.name} is confirmed${booking.bookingRef ? ` (${booking.bookingRef})` : ""}`;
  return { subject, text: rendered.text, html: rendered.html };
}
