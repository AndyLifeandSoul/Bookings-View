/**
 * Bookings that came across from DesignMyNight (Collins) keep their DMN-
 * reference. While DesignMyNight is still running, those guests get their
 * emails from it, so none of the automated guest emails here
 * (confirmations, changes, cancellations, reminders, follow-ups, payment
 * and pre-order emails) goes to them. Venue alerts and staff replies typed
 * by hand are unaffected.
 *
 * DesignMyNight is switched off on 16 December 2026 (DMN_SWITCH_OFF_DATE
 * overrides it, YYYY-MM-DD, UK date). From that day BookMeIn sends those
 * guests everything, the same as any other booking. The one-off "moved to
 * our new system" confirmation (send-move-confirmation.ts in the staff app)
 * is sent on purpose and ignores this.
 */
export const DMN_SWITCH_OFF_DATE = "2026-12-16";

function ukToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function designMyNightIsOff(now: Date = new Date()): boolean {
  const off = /^\d{4}-\d{2}-\d{2}$/.test(process.env.DMN_SWITCH_OFF_DATE ?? "") ? process.env.DMN_SWITCH_OFF_DATE! : DMN_SWITCH_OFF_DATE;
  return ukToday(now) >= off;
}

export function isDesignMyNightRef(bookingRef: string | null | undefined): boolean {
  return !!bookingRef && /^DMN-/i.test(bookingRef.trim());
}

export function guestEmailsHandledElsewhere(bookingRef: string | null | undefined, now: Date = new Date()): boolean {
  return isDesignMyNightRef(bookingRef) && !designMyNightIsOff(now);
}
