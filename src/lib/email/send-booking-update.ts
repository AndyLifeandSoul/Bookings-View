import { prisma } from "@/lib/db/client";
import { sendVenueMail } from "./send";
import { renderVenueEmail, type VenueBrand } from "./templates";
import { logOutboundEmail } from "./log-message";
import { resolveVenueLogoUrl } from "@/lib/venues/logo";
import { buildManageBookingLink } from "@/lib/pre-order/links";
import { guestEmailsHandledElsewhere } from "./other-system";
import { clock } from "@/lib/time/clock";

type UpdateEmailBooking = {
  customerName: string;
  bookingRef: string | null;
  manageToken: string | null;
  date: Date;
  startTime: string;
  partySize: number;
  bookingType: { name: string };
  venue: { name: string; email: string | null; logoUrl: string | null; logoImageType: string | null; brandColorHex: string | null; address: string | null; phone: string | null; slug: string };
};

/** The email itself, kept apart from the database and sending so it can be tested. */
export function renderBookingUpdate(booking: UpdateEmailBooking): { subject: string; text: string; html: string } {
  const brand: VenueBrand = {
    name: booking.venue.name,
    logoUrl: resolveVenueLogoUrl(booking.venue),
    brandColorHex: booking.venue.brandColorHex,
    address: booking.venue.address,
    phone: booking.venue.phone,
    email: booking.venue.email,
  };
  const dateLabel = booking.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const rendered = renderVenueEmail(brand, {
    heading: "Your booking has been updated",
    intro: [`Hi ${booking.customerName},`, `Your booking at ${booking.venue.name} has been updated. Here are the latest details.`],
    details: [
      ...(booking.bookingRef ? [{ label: "Reference", value: booking.bookingRef }] : []),
      { label: "Date", value: dateLabel },
      { label: "Time", value: clock(booking.startTime) },
      { label: "Booking type", value: booking.bookingType.name },
      { label: "Party size", value: String(booking.partySize) },
    ],
    ...(booking.manageToken ? { button: { label: "Manage your booking", url: buildManageBookingLink(booking.manageToken) } } : {}),
    outro: ["Need to change anything else? Use the button above, or just reply to this email."],
  });
  const subject = `Your booking is updated${booking.bookingRef ? ` (${booking.bookingRef})` : ""} for ${booking.venue.name}`;
  return { subject, text: rendered.text, html: rendered.html };
}

/**
 * "Your booking has been updated", when staff change a confirmed booking's
 * date, time or party size: from Details on the booking (unless staff
 * untick "Email the guest the new details") or by dragging it to a new time
 * in the diary. The same email the guest gets when they change it
 * themselves online (lib/bookings/notify.ts in the guest app), logged as a
 * "change" so the reminder rule counts it as their latest confirmation.
 */
export async function sendBookingUpdateEmail(bookingId: string): Promise<"sent" | "skipped" | "failed"> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      status: true,
      customerName: true,
      customerEmail: true,
      bookingRef: true,
      manageToken: true,
      date: true,
      startTime: true,
      partySize: true,
      bookingType: { select: { name: true } },
      venue: { select: { name: true, email: true, logoUrl: true, logoImageType: true, brandColorHex: true, address: true, phone: true, slug: true } },
    },
  });
  if (!booking || booking.status !== "CONFIRMED" || !booking.customerEmail || !booking.venue.email) return "skipped";
  if (guestEmailsHandledElsewhere(booking.bookingRef)) return "skipped";

  const { subject, text, html } = renderBookingUpdate(booking);
  const res = await sendVenueMail({ bookingId: booking.id, mailbox: booking.venue.email, to: booking.customerEmail, subject, text, html });
  if (!res.ok) {
    console.error(`[booking-update-email] ${booking.id} not sent: ${res.error}`);
    return "failed";
  }
  await logOutboundEmail(booking.id, subject, text, "change");
  return "sent";
}
