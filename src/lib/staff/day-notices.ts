import { prisma } from "@/lib/db/client";
import { toMinutes } from "@/lib/bookings/time";
import { clock } from "@/lib/time/clock";

/**
 * What's been set up in Admin for one date that staff on shift need to
 * know about, shown across the top of the diary and on the run sheet:
 * special dates from Opening hours (closed, different hours, private hire
 * only, a blocked part of the day), booking types switched off or on for
 * the date, and areas closed for the date.
 *
 * None of these stop staff adding a booking by hand (the staff booking
 * form doesn't check them), they only stop online bookings, which is
 * exactly why staff need to see them: someone taking a phone booking for
 * 18:45 on a night with 18:30-19:15 blocked would otherwise never know.
 */

export interface DayNotice {
  kind: "closed" | "hours" | "private" | "block" | "type-closed" | "type-open" | "area-closed";
  /** One line for people, e.g. "No online arrivals 18:30 to 19:15". */
  title: string;
  note: string | null;
}

/** A no-arrivals part of the day, to mark on the diary grid. Minutes since midnight; end can pass 1440. */
export interface DayBlock {
  startMinutes: number;
  endMinutes: number;
  label: string;
}

function span(start: string, end: string): { startMinutes: number; endMinutes: number } {
  const s = toMinutes(start);
  let e = toMinutes(end);
  if (e <= s) e += 24 * 60;
  return { startMinutes: s, endMinutes: e };
}

export async function getDayNotices(venueId: string, date: Date): Promise<{ notices: DayNotice[]; blocks: DayBlock[]; closedAreas: string[] }> {
  const inRange = { dateFrom: { lte: date }, dateTo: { gte: date } };
  const [overrides, typeOverrides, areaClosures] = await Promise.all([
    prisma.openingHoursOverride.findMany({ where: { venueId, ...inRange }, orderBy: [{ startTime: "asc" }, { createdAt: "asc" }] }),
    prisma.bookingTypeDateOverride.findMany({
      where: { ...inRange, bookingType: { venueId, active: true } },
      include: { bookingType: { select: { name: true, sortOrder: true } } },
    }),
    prisma.areaClosure.findMany({ where: { ...inRange, area: { venueId } }, include: { area: { select: { name: true } } } }),
  ]);

  const notices: DayNotice[] = [];
  const blocks: DayBlock[] = [];

  for (const o of overrides) {
    const note = o.note?.trim() || null;
    if (!o.canBook && !(o.startTime && o.endTime)) {
      notices.push({ kind: "closed", title: "Closed all day for online bookings", note });
    } else if (!o.canBook && o.startTime && o.endTime) {
      notices.push({ kind: "block", title: `No online arrivals ${clock(o.startTime)} to ${clock(o.endTime)}`, note });
      blocks.push({ ...span(o.startTime, o.endTime), label: note ? `No arrivals: ${note}` : "No arrivals" });
    } else if (o.startTime && o.endTime) {
      const times = `${clock(o.startTime)} to ${clock(o.endTime)}`;
      notices.push(
        o.mode === "PRIVATE_HIRE_ONLY"
          ? { kind: "private", title: `Private hire only, ${times}`, note }
          : { kind: "hours", title: `Different hours today: ${times}`, note },
      );
    }
  }

  typeOverrides.sort((a, b) => a.bookingType.sortOrder - b.bookingType.sortOrder || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  for (const t of typeOverrides) {
    const when = t.startTime && t.endTime ? ` ${clock(t.startTime)} to ${clock(t.endTime)}` : " all day";
    notices.push({
      kind: t.allow ? "type-open" : "type-closed",
      title: t.allow ? `${t.bookingType.name}: open for bookings${when}` : `${t.bookingType.name}: not bookable${when}`,
      note: t.note?.trim() || null,
    });
  }

  for (const a of areaClosures) {
    notices.push({ kind: "area-closed", title: `${a.area.name} closed`, note: a.note?.trim() || null });
  }

  // Closed areas' rows are shaded red on the diary grid, so nobody seats people there by hand.
  return { notices, blocks, closedAreas: [...new Set(areaClosures.map((a) => a.area.name))] };
}
