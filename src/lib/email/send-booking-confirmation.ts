import { prisma } from "@/lib/db/client";
import { sendVenueMail } from "./send";
import { renderVenueEmail, type VenueBrand } from "./templates";
import { buildManageBookingLink } from "@/lib/pre-order/links";
import { logOutboundEmail } from "./log-message";
import { resolveVenueLogoUrl } from "@/lib/venues/logo";
import { guestEmailsHandledElsewhere } from "@/lib/email/other-system";
import { clock } from "@/lib/time/clock";

/**
 * Sends the branded booking/enquiry confirmation for a staff-entered
 * booking and logs it onto the booking's message thread, mirroring what the
 * customer-facing widget already does in lifeandsoul-bookings'
 * create-booking. The staff "Add booking" / "Add enquiry" actions
 * (createManualBooking / createManualEnquiry) never sent this, so a
 * phoned-in booking got no confirmation and the thread showed nothing sent,
 * unlike an online booking. The copy, details block and subject lines are
 * kept identical to create-booking's so both entry points look the same to
 * the customer.
 *
 * Best-effort, exactly like the widget: sendVenueMail never throws (returns
 * ok:false instead), the thread log is written only after a successful send,
 * and the whole thing no-ops when there's no venue mailbox or no customer
 * email to send to, so a booking is never held up or rolled back over email.
 */
interface VenueForEmail {
  slug: string;
  name: string;
  email: string | null;
  logoUrl: string | null;
  logoImageType: string | null;
  brandColorHex: string | null;
  address: string | null;
  phone: string | null;
}

export async function sendBookingConfirmationEmail(params: {
  venue: VenueForEmail;
  bookingId: string;
  bookingRef: string | null;
  customerName: string;
  customerEmail: string | null;
  /** dayStart: UTC midnight standing for the venue-local calendar day. */
  date: Date;
  startTime: string;
  partySize: number;
  isEnquiry: boolean;
  bookingTypeName: string;
  /** Null for enquiries or older rows; the manage link is simply omitted when absent. */
  manageToken: string | null;
  /**
   * Staff confirmed this in BookMeIn (an enquiry turned into a booking, or a
   * resend). DesignMyNight knows nothing about that, so the guest has to
   * hear it from us even on an imported DMN- booking.
   */
  decidedHere?: boolean;
}): Promise<"sent" | "skipped" | "failed"> {
  const { venue, customerEmail } = params;
  if (!venue.email || !customerEmail) return "skipped";
  if (!params.decidedHere && guestEmailsHandledElsewhere(params.bookingRef)) return "skipped";

  const brand: VenueBrand = {
    name: venue.name,
    logoUrl: resolveVenueLogoUrl(venue),
    brandColorHex: venue.brandColorHex,
    address: venue.address,
    phone: venue.phone,
    email: venue.email,
  };

  // date is UTC-midnight standing for the venue-local day, so format in UTC
  // to always show that same calendar day (same convention as create-booking).
  const dateLabel = params.date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const details = [
    ...(params.bookingRef ? [{ label: "Reference", value: params.bookingRef }] : []),
    { label: "Date", value: dateLabel },
    { label: "Time", value: clock(params.startTime) },
    { label: "Booking type", value: params.bookingTypeName },
    { label: "Party size", value: String(params.partySize) },
  ];

  const rendered = renderVenueEmail(
    brand,
    params.isEnquiry
      ? {
          heading: "We've received your enquiry",
          intro: [
            `Hi ${params.customerName},`,
            `Thanks for your enquiry at ${venue.name}. We'll be in touch shortly to confirm.`,
          ],
          details,
          outro: ["Reply to this email if you need to change anything."],
        }
      : {
          heading: "Your booking is confirmed",
          intro: [
            `Hi ${params.customerName},`,
            `Your booking at ${venue.name} is confirmed. We look forward to seeing you.`,
          ],
          details,
          ...(params.manageToken
            ? { button: { label: "Manage your booking", url: buildManageBookingLink(params.manageToken) } }
            : {}),
          outro: [
            "Need to change your party size or cancel? Use the button above, or just reply to this email.",
          ],
        },
  );
  const subject = params.isEnquiry
    ? `We've received your enquiry${params.bookingRef ? ` ${params.bookingRef}` : ""} for ${venue.name}`
    : `Your booking is confirmed${params.bookingRef ? ` (${params.bookingRef})` : ""} for ${venue.name}`;

  const result = await sendVenueMail({
    bookingId: params.bookingId,
    mailbox: venue.email,
    to: customerEmail,
    subject,
    text: rendered.text,
    html: rendered.html,
  });
  if (!result.ok) {
    console.error(`[booking-confirmation] ${params.bookingId} not sent: ${result.error}`);
    return "failed";
  }
  await logOutboundEmail(params.bookingId, subject, rendered.text, params.isEnquiry ? "enquiry_received" : "confirmation");
  return "sent";
}

/**
 * Loads a booking and sends its confirmation as staff confirming it in
 * BookMeIn (see decidedHere). Used when an enquiry is confirmed, whichever
 * screen it's done from, and by "Email confirmation" on the booking.
 */
export async function sendStaffConfirmation(bookingId: string): Promise<"sent" | "skipped" | "failed"> {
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
      bookingType: { select: { name: true } },
      venue: { select: { slug: true, name: true, email: true, logoUrl: true, logoImageType: true, brandColorHex: true, address: true, phone: true } },
    },
  });
  if (!booking || booking.status !== "CONFIRMED") return "skipped";
  return sendBookingConfirmationEmail({
    venue: booking.venue,
    bookingId: booking.id,
    bookingRef: booking.bookingRef,
    customerName: booking.customerName,
    customerEmail: booking.customerEmail,
    date: booking.date,
    startTime: booking.startTime,
    partySize: booking.partySize,
    bookingTypeName: booking.bookingType.name,
    isEnquiry: false,
    manageToken: booking.manageToken,
    decidedHere: true,
  });
}
