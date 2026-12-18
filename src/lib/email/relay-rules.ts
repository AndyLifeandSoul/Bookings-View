/**
 * The rules the email relay (webhooks/inbound-email) applies before passing
 * a message on. Pure functions, no database, so they're checked on their own.
 */

/** How long after the booking date its relay addresses keep working. */
export const RELAY_DAYS_AFTER_BOOKING = 30;

/** True once the booking date is more than 30 days ago. */
export function relayExpired(bookingDate: Date, now: Date = new Date()): boolean {
  const cutoff = new Date(bookingDate.getTime() + (RELAY_DAYS_AFTER_BOOKING + 1) * 24 * 60 * 60 * 1000);
  return now >= cutoff;
}

/**
 * An automatic message (out-of-office, delivery report, mailing list), which
 * must never be relayed: two auto-responders can otherwise answer each other
 * forever. Auto-Submitted is the standard header (RFC 3834); anything but
 * "no" means automatic. The others are what Outlook and older systems use.
 */
export function isAutomatic(header: (name: string) => string | undefined): boolean {
  const auto = header("auto-submitted")?.trim().toLowerCase();
  if (auto && auto !== "no") return true;
  const precedence = header("precedence")?.trim().toLowerCase();
  if (precedence && ["bulk", "junk", "list", "auto_reply"].includes(precedence)) return true;
  if (header("x-autoreply") || header("x-autorespond")) return true;
  const suppress = header("x-auto-response-suppress")?.toLowerCase() ?? "";
  // Outlook marks its own out-of-office replies with OOF/AutoReply here.
  if (/\b(oof|autoreply)\b/.test(suppress) && /out of office|automatic reply/i.test(header("subject") ?? "")) return true;
  return false;
}

/** SES marked it as spam or carrying a virus. */
export function isSpamOrVirus(receipt: { spamVerdict?: { status?: string }; virusVerdict?: { status?: string } } | undefined): boolean {
  return receipt?.spamVerdict?.status === "FAIL" || receipt?.virusVerdict?.status === "FAIL";
}

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.co.uk", "live.com", "live.co.uk", "msn.com",
  "yahoo.com", "yahoo.co.uk", "icloud.com", "me.com", "mac.com", "aol.com", "btinternet.com", "sky.com", "proton.me", "protonmail.com",
]);

const domainOf = (email: string) => email.trim().toLowerCase().split("@")[1] ?? "";

/**
 * Whether mail sent to the guest's relay (v-) address really came from the
 * venue. The v- address only ever reaches the venue's own inbox, but if it
 * leaked, anyone could otherwise email the guest looking like the venue.
 * Accepted when the sender is the venue's email or alert inbox, or shares
 * the venue's own (non-webmail) domain, and Amazon checked the sender
 * wasn't faked (SPF or DKIM passed, DMARC didn't fail).
 */
export function isFromVenue(params: {
  from: string | undefined;
  venueEmails: (string | null | undefined)[];
  receipt?: { spfVerdict?: { status?: string }; dkimVerdict?: { status?: string }; dmarcVerdict?: { status?: string } };
}): boolean {
  const from = params.from?.trim().toLowerCase();
  if (!from || !from.includes("@")) return false;
  const r = params.receipt;
  if (r?.dmarcVerdict?.status === "FAIL") return false;
  if (r && r.spfVerdict?.status !== "PASS" && r.dkimVerdict?.status !== "PASS") return false;
  const venue = params.venueEmails.filter((e): e is string => !!e).map((e) => e.trim().toLowerCase());
  if (venue.includes(from)) return true;
  const d = domainOf(from);
  return !!d && !FREE_MAIL.has(d) && venue.some((e) => domainOf(e) === d);
}
