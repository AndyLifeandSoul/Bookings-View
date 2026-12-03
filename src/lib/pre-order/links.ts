/**
 * The customer-facing pre-order portal (/pre-order/[token]), and the Dojo
 * checkout return/cancel landing pages (/payment-received,
 * /payment-cancelled), all live in the separate lifeandsoul-bookings app,
 * not here - see PreOrderInvite's doc comment in schema.prisma. Also used
 * to build the returnUrl/cancelUrl for staff-raised payment requests (see
 * requestPayment/addPreOrderItems in the booking details actions.ts).
 * Defaults to the real production domain rather than being hard-required,
 * same reasoning as sendMailAs being a no-op without Graph config: a
 * missing env var here shouldn't 500 the booking details page, just point
 * at the one domain that's ever actually hosted this in practice.
 */
export function getCustomerAppUrl(): string {
  return (process.env.CUSTOMER_APP_URL || "https://bookmein.now").replace(/\/+$/, "");
}

/** The link staff copy/paste to send a customer to their pre-order portal (manual delivery for now, see PreOrderInvite's doc comment - no automated email). */
export function buildPreOrderLink(token: string): string {
  return `${getCustomerAppUrl()}/pre-order/${token}`;
}

/** The customer self-service manage link (change party size / cancel), sent in confirmation and reminder emails. Lives in the customer app, same as the pre-order portal. */
export function buildManageBookingLink(manageToken: string): string {
  return `${getCustomerAppUrl()}/manage-booking/${manageToken}`;
}

/**
 * Server-to-server calls to the guest app's internal APIs (payments, money
 * actions, the availability preview). Goes over Railway's private network
 * when CUSTOMER_APP_INTERNAL_URL is set (e.g.
 * http://lifeandsoul-bookings.railway.internal:8080), audit H7/D11, and
 * falls back to the public address only when the private one can't be
 * connected to at all, so a request is never sent twice.
 */
export async function fetchCustomerApi(path: string, init?: RequestInit): Promise<Response> {
  const internal = process.env.CUSTOMER_APP_INTERNAL_URL?.replace(/\/+$/, "");
  if (internal) {
    try {
      return await fetch(`${internal}${path}`, init);
    } catch (err) {
      const code = (err as { cause?: { code?: string } })?.cause?.code;
      if (!code || !["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH"].includes(code)) throw err;
      console.warn(`[customer-api] private address unreachable (${code}), using the public one`);
    }
  }
  return fetch(`${getCustomerAppUrl()}${path}`, init);
}
