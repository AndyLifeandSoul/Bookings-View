import { sendMailViaSmtp } from "./smtp-client";
import { sendMailAs as sendMailViaGraph } from "./graph-client";
import { isMailboxCredentialsConfigured } from "./credentials";
import { mailRoute } from "./route";
import { sendViaSes } from "./ses";
import { isSuppressed } from "./suppression";

/**
 * The one entry point for sending a venue email from this app (staff
 * replies), picking the transport by what's configured, mirroring
 * lifeandsoul-bookings' send.ts:
 *  - SMTP (smtp-client.ts) when SMTP_CREDENTIALS_JSON is set. Andy's real
 *    transport.
 *  - Microsoft Graph (graph-client.ts) as a fallback when only the GRAPH_*
 *    vars are set.
 *  - A safe no-op otherwise (ok:false), so a reply is still logged.
 */
export interface SendVenueMailParams {
  mailbox: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  /**
   * The booking this email is about, when there is one. For companies on
   * BookMeIn's own email it gives the guest a reply address that files
   * their reply in the booking's Messages tab (see ses.ts).
   */
  bookingId?: string;
  /**
   * A venue alert about this booking. On BookMeIn's own email its Reply-To
   * is the booking's venue relay address, so replying reaches the guest.
   */
  venueAlertFor?: string;
}

export interface SendVenueMailResult {
  ok: boolean;
  error?: string;
}

/** The error when the address is on the do-not-email list. */
export const SUPPRESSED = "This address bounced or reported our email as spam, so we no longer email it.";

export async function sendVenueMail(params: SendVenueMailParams): Promise<SendVenueMailResult> {
  // Never email an address that hard-bounced or complained (see suppression.ts).
  if (await isSuppressed(params.to)) return { ok: false, error: SUPPRESSED };
  // BookMeIn's own email (SES) for every company, unless the company is
  // switched to its own Microsoft 365 (see route.ts); a venue with nothing
  // set up sends nothing.
  const route = await mailRoute({ mailbox: params.mailbox, bookingId: params.bookingId, venueAlertFor: params.venueAlertFor });
  if (route.kind === "none") return { ok: false, error: "Email isn't configured yet." };
  if (route.kind === "ses") {
    return sendViaSes({
      fromName: route.fromName,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      replyTo: route.replyTo,
      bookingId: route.bookingId,
    });
  }
  // Prefer Graph whenever the app registration is configured. Microsoft is
  // disabling basic auth on these mailboxes (IMAP already, SMTP AUTH
  // following), so Graph over modern OAuth is the transport that keeps
  // working, and it now carries the branded HTML too (see graph-client.ts).
  // SMTP stays only as a fallback for a Graph-less setup.
  if (process.env.GRAPH_TENANT_ID && process.env.GRAPH_CLIENT_ID && process.env.GRAPH_CLIENT_SECRET) {
    return sendMailViaGraph(params.mailbox, params.to, params.subject, params.text, params.html);
  }
  if (isMailboxCredentialsConfigured()) {
    return sendMailViaSmtp(params);
  }
  return { ok: false, error: "Email isn't configured yet." };
}
