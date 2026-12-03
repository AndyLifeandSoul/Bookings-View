/**
 * A time for people to read. Times after midnight are stored as 24:30,
 * 25:00 and so on (the booking still belongs to the evening it started),
 * but staff and guests should see 00:30 and 01:00. Anything that isn't an
 * "HH:mm" string comes back unchanged.
 */
export function clock(time: string | null | undefined): string {
  if (!time) return time ?? "";
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const h = Number(m[1]) % 24;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}
