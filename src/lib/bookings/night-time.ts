import { formatMinutes, toMinutes } from "@/lib/bookings/time";

/**
 * Times before this on a staff form are the early hours of the same night,
 * not the morning of that date. Every venue on BookMeIn is an evening venue,
 * so 00:00 to 05:59 entered for Friday means Friday night (stored 24:00 to
 * 29:59), the same way the guest site stores them (audit D2).
 */
export const NIGHT_ROLLOVER_MINUTES = 6 * 60;

/** "00:30" becomes "24:30"; "19:00" and an already-stored "24:30" are unchanged. */
export function nightTime(time: string): string {
  const m = toMinutes(time);
  return m < NIGHT_ROLLOVER_MINUTES ? formatMinutes(m + 24 * 60) : formatMinutes(m);
}

/**
 * Both ends of a booking as stored. The leaving time is moved past midnight
 * whenever it would otherwise be at or before the arrival time
 * (arrive 23:00, leave 01:00 is 23:00 to 25:00).
 */
export function nightRange(startTime: string, endTime: string): { startTime: string; endTime: string } {
  const start = toMinutes(nightTime(startTime));
  let end = toMinutes(endTime);
  while (end <= start) end += 24 * 60;
  return { startTime: formatMinutes(start), endTime: formatMinutes(end) };
}
