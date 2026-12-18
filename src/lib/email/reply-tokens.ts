import { prisma } from "../db/client";
import { newReplyToken } from "./reply-address";

export { customerReplyAddress, newReplyToken, parseReplyAddress, venueReplyAddress } from "./reply-address";

/**
 * Relay addresses for a booking's emails, on the reply domain.
 *
 *   c-<customerReplyToken>@reply.bookmein.now  the guest writes to this
 *     (Reply-To on every guest email); it's relayed to the venue's inbox.
 *   v-<venueReplyToken>@reply.bookmein.now     the venue writes to this
 *     (Reply-To on the venue's booking alerts, and the From on relayed guest
 *     mail); it's relayed to the guest.
 *
 * Neither side ever sees the other's real address. Tokens are random (120
 * bits), stored on the booking, and made the first time either is needed,
 * so every way a booking can be created gets them without changes.
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */

/** The booking's two tokens, making and storing any that are missing. */
export async function ensureReplyTokens(bookingId: string): Promise<{ customer: string; venue: string } | null> {
  const current = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { customerReplyToken: true, venueReplyToken: true },
  });
  if (!current) return null;
  if (current.customerReplyToken && current.venueReplyToken) {
    return { customer: current.customerReplyToken, venue: current.venueReplyToken };
  }
  // Only fills empty ones, so two emails sent at once can't end up with
  // different tokens: whichever write lands first wins, then we re-read.
  if (!current.customerReplyToken) {
    await prisma.booking.updateMany({ where: { id: bookingId, customerReplyToken: null }, data: { customerReplyToken: newReplyToken() } });
  }
  if (!current.venueReplyToken) {
    await prisma.booking.updateMany({ where: { id: bookingId, venueReplyToken: null }, data: { venueReplyToken: newReplyToken() } });
  }
  const after = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { customerReplyToken: true, venueReplyToken: true },
  });
  return after?.customerReplyToken && after.venueReplyToken ? { customer: after.customerReplyToken, venue: after.venueReplyToken } : null;
}
