import { prisma } from "@/lib/db/client";
import { sendVenueMail } from "./send";
import { renderVenueEmail, type VenueBrand } from "./templates";
import { logOutboundEmail } from "./log-message";
import { resolveVenueLogoUrl } from "@/lib/venues/logo";
import { clock } from "@/lib/time/clock";

/**
 * Tells the guest their booking is cancelled, when staff cancel it in
 * BookMeIn: from Cancel booking, or by setting Status to Cancelled in
 * Details. Sent for imported DesignMyNight bookings too: DesignMyNight
 * doesn't know about a cancellation made here, so the guest would
 * otherwise hear nothing.
 */
export async function sendCancellationEmail(
  bookingId: string,
  /**
   * wasEnquiry: the guest only ever had an enquiry, never a confirmed
   * booking, so they get "we can't take your enquiry" rather than "your
   * booking is cancelled" (which confused people).
   */
  opts: { reason?: string | null; refunded?: boolean; wasEnquiry?: boolean } = {},
): Promise<"sent" | "skipped" | "failed"> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      customerName: true,
      customerEmail: true,
      bookingRef: true,
      date: true,
      startTime: true,
      venue: { select: { name: true, email: true, logoUrl: true, logoImageType: true, brandColorHex: true, address: true, phone: true, slug: true } },
    },
  });
  if (!booking || !booking.customerEmail || !booking.venue.email) return "skipped";
  const brand: VenueBrand = {
    name: booking.venue.name,
    logoUrl: resolveVenueLogoUrl(booking.venue),
    brandColorHex: booking.venue.brandColorHex,
    address: booking.venue.address,
    phone: booking.venue.phone,
    email: booking.venue.email,
  };
  const dateLabel = booking.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const refundLine = opts.refunded ? ["Anything you paid has been refunded to your card and should arrive within 5 to 10 working days."] : [];
  const rendered = opts.wasEnquiry
    ? renderVenueEmail(brand, {
        heading: "About your enquiry",
        intro: [
          `Hi ${booking.customerName},`,
          `Thanks for your enquiry about ${dateLabel} at ${clock(booking.startTime)}. We're sorry, but ${booking.venue.name} isn't able to take it this time.${opts.reason ? ` ${opts.reason}` : ""}`,
          "Nothing was booked, so there's nothing for you to cancel.",
          ...refundLine,
        ],
        outro: ["If another date would work, just reply to this email and we'll see what we can do."],
      })
    : renderVenueEmail(brand, {
        heading: "Your booking has been cancelled",
        intro: [
          `Hi ${booking.customerName},`,
          `We're sorry, your booking at ${booking.venue.name} on ${dateLabel} at ${clock(booking.startTime)} has been cancelled.${opts.reason ? ` ${opts.reason}` : ""}`,
          ...refundLine,
        ],
        outro: ["Reply to this email if you have any questions."],
      });
  const subject = opts.wasEnquiry
    ? `Your enquiry at ${booking.venue.name} for ${dateLabel}`
    : `Your booking${booking.bookingRef ? ` ${booking.bookingRef}` : ""} at ${booking.venue.name} is cancelled`;
  const res = await sendVenueMail({ bookingId: booking.id, mailbox: booking.venue.email, to: booking.customerEmail, subject, text: rendered.text, html: rendered.html });
  if (!res.ok) {
    console.error(`[cancellation-email] ${booking.id} not sent: ${res.error}`);
    return "failed";
  }
  await logOutboundEmail(booking.id, subject, rendered.text, opts.wasEnquiry ? "enquiry_declined" : "cancellation");
  return "sent";
}
