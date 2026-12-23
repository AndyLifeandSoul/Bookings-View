import Link from "next/link";
import { CalendarOff, MessageSquare, MessageSquareText, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { DiaryBooking } from "./diary-grid";

/**
 * The diary for a business with no tables (courses, classes, visits): the
 * day as a list of sessions, each with its places filled and who's coming.
 * A session is one booking type at one start time. Sessions with a set time
 * show even before anyone has booked, so an empty course is visible too.
 */

export interface SessionType {
  id: string;
  name: string;
  color: string | null;
  capacityMode: "TABLES" | "TICKETED";
  ticketCapacity: number | null;
  minDurationMinutes: number;
  earliestBookingTime: string | null;
  latestBookingTime: string | null;
  availableDaysOfWeek: number[];
  dayWindows: { dayOfWeek: number; earliestBookingTime: string; latestBookingTime: string; minDurationMinutes: number | null }[];
  dateOverrides: { dateFrom: Date; dateTo: Date; allow: boolean; startTime: string | null; endTime: string | null }[];
}

export interface SessionBooking extends DiaryBooking {
  bookingTypeId: string;
}

interface Session {
  key: string;
  typeName: string;
  color: string | null;
  startTime: string;
  endTime: string;
  capacity: number | null;
  bookings: SessionBooking[];
}

const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const fromMinutes = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** Stored times can run past midnight ("25:00"); show them as a clock. */
const clock = (t: string) => fromMinutes(toMinutes(t));

/** Start times this type runs at a set time on this day, before anyone books. */
export function plannedStarts(t: SessionType, date: Date): { start: string; end: string }[] {
  if (t.capacityMode !== "TICKETED") return [];
  const ms = date.getTime();
  const covering = t.dateOverrides.filter((o) => o.dateFrom.getTime() <= ms && o.dateTo.getTime() >= ms);
  const withTime = covering.find((o) => o.allow && o.startTime);
  if (withTime?.startTime) {
    const end = withTime.endTime ?? fromMinutes(toMinutes(withTime.startTime) + t.minDurationMinutes);
    return [{ start: withTime.startTime, end }];
  }
  if (covering.some((o) => !o.allow)) return [];
  const dow = date.getUTCDay();
  const window = t.dayWindows.find((w) => w.dayOfWeek === dow);
  if (window) {
    if (window.earliestBookingTime !== window.latestBookingTime) return [];
    const len = window.minDurationMinutes ?? t.minDurationMinutes;
    return [{ start: window.earliestBookingTime, end: fromMinutes(toMinutes(window.earliestBookingTime) + len) }];
  }
  if (t.dayWindows.length > 0) return [];
  if (t.availableDaysOfWeek.length > 0 && !t.availableDaysOfWeek.includes(dow)) return [];
  if (!t.earliestBookingTime || t.earliestBookingTime !== t.latestBookingTime) return [];
  return [{ start: t.earliestBookingTime, end: fromMinutes(toMinutes(t.earliestBookingTime) + t.minDurationMinutes) }];
}

export function buildSessions(types: SessionType[], bookings: SessionBooking[], date: Date): Session[] {
  const byId = new Map(types.map((t) => [t.id, t]));
  const sessions = new Map<string, Session>();
  const capacityOf = (t: SessionType | undefined) => (t?.capacityMode === "TICKETED" ? (t.ticketCapacity ?? 0) : null);
  for (const t of types) {
    for (const p of plannedStarts(t, date)) {
      const key = `${t.id}@${toMinutes(p.start)}`;
      sessions.set(key, { key, typeName: t.name, color: t.color, startTime: p.start, endTime: p.end, capacity: capacityOf(t), bookings: [] });
    }
  }
  for (const b of bookings) {
    const key = `${b.bookingTypeId}@${toMinutes(b.startTime)}`;
    const t = byId.get(b.bookingTypeId);
    const s = sessions.get(key) ?? {
      key,
      typeName: b.bookingTypeName,
      color: b.bookingTypeColor,
      startTime: b.startTime,
      endTime: b.endTime,
      capacity: capacityOf(t),
      bookings: [],
    };
    if (toMinutes(b.endTime) > toMinutes(s.endTime)) s.endTime = b.endTime;
    s.bookings.push(b);
    sessions.set(key, s);
  }
  return [...sessions.values()].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || a.typeName.localeCompare(b.typeName));
}

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING_PAYMENT: { label: "Awaiting payment", cls: "bg-amber-50 text-amber-800" },
  ENQUIRY: { label: "Enquiry", cls: "bg-blue-50 text-blue-800" },
  NO_SHOW: { label: "No-show", cls: "bg-red-50 text-red-800" },
};

export function SessionsDay({
  venueSlug,
  sessions,
  closedLabel,
  person,
  people,
}: {
  venueSlug: string;
  sessions: Session[];
  /** Shown when there's nothing on: "Closed on Monday 4 January" or "Nothing booked". */
  closedLabel: string;
  person: string;
  people: string;
}) {
  if (sessions.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
          <CalendarOff className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <p className="text-sm text-zinc-500">{closedLabel}</p>
      </Card>
    );
  }
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {sessions.map((s) => {
        const booked = s.bookings.reduce((n, b) => n + b.partySize, 0);
        const left = s.capacity == null ? null : s.capacity - booked;
        const pct = s.capacity ? Math.min(100, Math.round((booked / s.capacity) * 100)) : 0;
        const arrived = s.bookings.filter((b) => b.checkedInAt).reduce((n, b) => n + b.partySize, 0);
        return (
          <Card key={s.key} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold tabular-nums text-zinc-500">
                  {clock(s.startTime)} to {clock(s.endTime)}
                </p>
                <h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold tracking-tight text-zinc-900">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color ?? "var(--accent)" }} />
                  <span className="truncate">{s.typeName}</span>
                </h2>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums text-zinc-900">
                  {s.capacity == null ? `${booked} ${booked === 1 ? person : people}` : `${booked} of ${s.capacity} places`}
                </p>
                <p className={`text-xs ${left != null && left <= 0 ? "font-semibold text-[var(--danger-soft-text)]" : "text-zinc-500"}`}>
                  {left == null ? "" : left <= 0 ? "Full" : `${left} left`}
                  {arrived > 0 && `${left == null ? "" : " · "}${arrived} checked in`}
                </p>
              </div>
            </div>
            {s.capacity != null && (
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100" aria-hidden="true">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
              </div>
            )}
            {s.bookings.length === 0 ? (
              <p className="text-sm text-zinc-500">No one booked yet.</p>
            ) : (
              <ul className="-mx-2 flex flex-col">
                {s.bookings.map((b) => {
                  const status = b.checkedInAt ? { label: "Checked in", cls: "bg-[var(--success-soft)] text-[var(--success-soft-text)]" } : STATUS[b.status];
                  return (
                    <li key={b.id}>
                      <Link
                        href={`/staff/${venueSlug}/bookings/${b.id}`}
                        scroll={false}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-zinc-50"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="font-medium text-zinc-900">{b.customerName}</span>
                          {b.hasUnreadMessage && (
                            <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--info-soft)] px-1.5 py-0.5 align-middle text-[11px] font-medium text-[var(--info-soft-text)]">
                              <MessageSquare className="h-3 w-3" strokeWidth={2.25} />
                              Unread
                            </span>
                          )}
                          {b.partySize > 1 && <span className="ml-1.5 text-zinc-500">{b.partySize} places</span>}
                          {(b.notes || b.allergy) && (
                            <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-500">
                              {b.allergy ? <TriangleAlert className="h-3 w-3 shrink-0 text-amber-600" strokeWidth={2.25} /> : <MessageSquareText className="h-3 w-3 shrink-0" strokeWidth={2.25} />}
                              <span className="truncate">{[b.allergy, b.notes].filter(Boolean).join(" / ")}</span>
                            </span>
                          )}
                        </span>
                        {status && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status.cls}`}>{status.label}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}
