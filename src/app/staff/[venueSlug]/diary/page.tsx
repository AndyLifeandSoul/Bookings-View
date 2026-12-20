import Link from "next/link";
import { LayoutGrid, ListChecks, ArrowLeft, ArrowRight, List, CalendarOff, CalendarDays, Printer } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { guestFlagsFor } from "@/lib/admin/guest-flags";
import { requireStaffVenue } from "@/lib/staff/require-staff-venue";
import { getDayWindow } from "@/lib/staff/get-day-window";
import { DiaryGrid, type DiaryBooking, type DiaryTable } from "./diary-grid";
import { DiarySidebar } from "./diary-sidebar";
import { DiaryNewMenu } from "./new-menu";
import { RefreshButton } from "./refresh-button";
import { DateJump } from "./date-jump";
import { DayPanel, type DiaryNoteView } from "./day-panel";
import { getDayNotices } from "@/lib/staff/day-notices";
import { naturalSortTables } from "@/lib/tables/natural-sort";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getBusinessInfo } from "@/lib/business/get-business-type";
import { SessionsDay, buildSessions, type SessionBooking } from "./sessions-day";

export const dynamic = "force-dynamic";

export default async function DiaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ venueSlug: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const { venueSlug } = await params;
  const { date: dateParam } = await searchParams;
  const { venue, session } = await requireStaffVenue(venueSlug);

  const today = todayStr();
  const dateStr = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  const prevDate = addDays(dateStr, -1);
  const nextDate = addDays(dateStr, 1);
  const isToday = dateStr === today;
  // Last night's diary is still "live" in the small hours (a 01:00 close).
  const isLastNight = nextDate === today;

  const [tables, bookingRows, bookingTypes, window, dayInfo, noteRows, business] = await Promise.all([
    prisma.table.findMany({
      where: { venueId: venue.id, active: true },
      // No orderBy here - sorted below with naturalSortTables instead. See
      // that function's doc comment for why: ordering by area priority put
      // every unassigned-area table at the bottom (Postgres NULLS LAST),
      // regardless of its label.
      include: { area: { select: { name: true } } },
    }),
    prisma.booking.findMany({
      where: { venueId: venue.id, date, status: { not: "CANCELLED" } },
      include: {
        bookingType: { select: { name: true, color: true } },
        bookingTables: { select: { tableId: true } },
        preOrder: { select: { id: true } },
        // Any unread inbound reply, and any captured payment - surfaced as
        // icons on the sidebar row so staff don't have to open each booking.
        messages: { where: { direction: "INBOUND", read: false }, select: { id: true }, take: 1 },
        payments: { where: { status: "CAPTURED" }, select: { id: true }, take: 1 },
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.bookingType.findMany({
      where: { venueId: venue.id, active: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        capacityMode: true,
        ticketCapacity: true,
        minDurationMinutes: true,
        earliestBookingTime: true,
        latestBookingTime: true,
        availableDaysOfWeek: true,
        dayWindows: { select: { dayOfWeek: true, earliestBookingTime: true, latestBookingTime: true, minDurationMinutes: true } },
        dateOverrides: { where: { dateFrom: { lte: date }, dateTo: { gte: date } }, select: { dateFrom: true, dateTo: true, allow: true, startTime: true, endTime: true } },
      },
    }),
    getDayWindow(venue.id, date),
    getDayNotices(venue.id, date),
    prisma.diaryNote.findMany({ where: { venueId: venue.id, date }, orderBy: { createdAt: "asc" } }),
    getBusinessInfo(session.companyId),
  ]);
  const usesTables = business.features.tables;

  const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: venue.timezone, hour: "2-digit", minute: "2-digit" });
  const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: venue.timezone, day: "numeric", month: "short" });
  const notes: DiaryNoteView[] = noteRows.map((n) => {
    const changed = n.updatedBy && n.updatedAt.getTime() - n.createdAt.getTime() > 1000;
    const at = changed ? n.updatedAt : n.createdAt;
    const sameDay = dayFmt.format(at) === dayFmt.format(new Date());
    const when = sameDay ? timeFmt.format(at) : `${dayFmt.format(at)} ${timeFmt.format(at)}`;
    return { id: n.id, text: n.text, byLine: changed ? `Changed by ${n.updatedBy}, ${when}` : `${n.createdBy}, ${when}` };
  });

  // Each area's tables together, areas in the order their first table
  // comes: a venue whose bar tables (T1, T2, T15, T16) share an area gets
  // one "Ground Floor 2" band with all four, not the area split in two.
  const sorted = naturalSortTables(tables);
  const areaOrder = [...new Set(sorted.map((t) => t.area?.name ?? ""))];
  const grouped = areaOrder.flatMap((name) => sorted.filter((t) => (t.area?.name ?? "") === name));
  const diaryTables: DiaryTable[] = grouped.map((t) => ({
    id: t.id,
    label: t.label,
    areaName: t.area?.name ?? null,
    minCovers: t.minCovers,
    maxCovers: t.maxCovers,
  }));
  const flags = await guestFlagsFor(bookingRows);
  const diaryBookings: SessionBooking[] = bookingRows.map((b) => ({
    id: b.id,
    bookingTypeId: b.bookingTypeId,
    customerName: b.customerName,
    partySize: b.partySize,
    status: b.status,
    startTime: b.startTime,
    endTime: b.endTime,
    bookingTypeName: b.bookingType.name,
    bookingTypeColor: b.bookingType.color,
    tableIds: b.bookingTables.map((bt) => bt.tableId),
    checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
    checkedOutAt: b.checkedOutAt ? b.checkedOutAt.toISOString() : null,
    notes: [b.notes, b.staffNotes].filter(Boolean).join(" / ") || null,
    allergy: b.dietaryNotes || flags.get(b.id)?.allergies || null,
    tags: flags.get(b.id)?.tags ?? [],
    occasion: b.occasion,
    hasPreOrder: Boolean(b.preOrder),
    hasUnreadMessage: b.messages.length > 0,
    hasPayment: b.payments.length > 0,
  }));

  // A day with no weekly hours and no exception is "closed" per getDayWindow,
  // but if there happen to be real bookings on it anyway (a manually
  // entered phone booking on an otherwise-closed day, say), show a window
  // wide enough to cover them rather than hiding real data.
  const effectiveWindow = window.closed && diaryBookings.length > 0 ? widenToFit(diaryBookings) : window;

  return (
    <div className="flex flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:pb-3">
      <div className="animate-in w-full">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{venue.name} {business.words.diary}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RefreshButton />
            <DiaryNewMenu walkIns={usesTables} walkIn={{ venueId: venue.id, venueSlug: venue.slug, dateStr, tables: diaryTables, bookingTypes: bookingTypes.map((t) => ({ id: t.id, name: t.name })) }} />
            {session.role !== "STAFF" && usesTables && (
              <>
                <Link href={`/staff/${venue.slug}/floor`} className={buttonStyles("ghost", "sm")}>
                  <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Floor
                </Link>
                <Link href={`/staff/${venue.slug}/guest-list?date=${dateStr}`} className={buttonStyles("ghost", "sm")}>
                  <ListChecks className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Guest list
                </Link>
              </>
            )}
            <Link href={`/staff/${venue.slug}/run-sheet?date=${dateStr}`} className={buttonStyles("ghost", "sm")}>
              <Printer className="h-3.5 w-3.5" strokeWidth={2.25} />
              Run sheet
            </Link>
            <Link href={`/staff/${venue.slug}/list`} className={buttonStyles("ghost", "sm")}>
              <List className="h-3.5 w-3.5" strokeWidth={2.25} />
              List view
            </Link>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Link href={`/staff/${venue.slug}/diary?date=${prevDate}`} className={buttonStyles("secondary", "sm")}>
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.25} />
            Prev
          </Link>
          <DateJump venueSlug={venue.slug} dateStr={dateStr} label={shortDate(dateStr)} />
          <Link href={`/staff/${venue.slug}/diary?date=${nextDate}`} className={buttonStyles("secondary", "sm")}>
            Next
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
          </Link>
          {!isToday && (
            <Link href={`/staff/${venue.slug}/diary`} className={buttonStyles("ghost", "sm")}>
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={2.25} />
              Today
            </Link>
          )}
        </div>

        <DayPanel
          venueId={venue.id}
          venueSlug={venue.slug}
          dateStr={dateStr}
          notices={dayInfo.notices}
          notes={notes}
          adminHref={session.role === "STAFF" ? null : `/admin/${venue.slug}/hours`}
        />

        <div className="mt-6">
          {!usesTables ? (
            <SessionsDay
              venueSlug={venue.slug}
              sessions={buildSessions(bookingTypes, diaryBookings, date)}
              closedLabel={window.closed ? `${venue.name} is closed on ${formatDate(date)}.` : `Nothing booked on ${formatDate(date)}.`}
              person={business.words.person}
              people={business.words.people}
            />
          ) : tables.length === 0 ? (
            <Card className="flex flex-col items-center gap-2 py-10 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                <CalendarOff className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <p className="text-sm text-zinc-500">No tables set up for this venue yet. See Tables &amp; Areas in Admin.</p>
            </Card>
          ) : effectiveWindow.closed ? (
            <Card className="flex flex-col items-center gap-2 py-10 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                <CalendarOff className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <p className="text-sm text-zinc-500">
                {venue.name} is closed on {formatDate(date)}.
              </p>
            </Card>
          ) : (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
              {/* On a laptop both columns stick under the top bar and scroll on their own,
                  so a long bookings list never drags the grid (and its time bar) off screen. */}
              <aside className="w-full lg:sticky lg:top-[calc(var(--topbar-h,3.75rem)+0.75rem)] lg:max-h-[calc(100dvh-var(--topbar-h,3.75rem)-1.5rem)] lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:overscroll-contain lg:pb-1">
                <DiarySidebar venueSlug={venue.slug} bookings={diaryBookings} tables={diaryTables} />
              </aside>
              <div className="min-w-0 flex-1 lg:sticky lg:top-[calc(var(--topbar-h,3.75rem)+0.75rem)]">
                <DiaryGrid
                  venueId={venue.id}
                  venueSlug={venue.slug}
                  tables={diaryTables}
                  bookings={diaryBookings}
                  startMinutes={effectiveWindow.startMinutes}
                  endMinutes={effectiveWindow.endMinutes}
                  blocks={dayInfo.blocks}
                  closedAreas={dayInfo.closedAreas}
                  dateKey={dateStr}
                  isToday={isToday}
                  isLastNight={isLastNight}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The diary's date label, always the same shape ("Wed 05 Nov 2026") so it
 * doesn't change width from day to day and nudge the Prev/Next buttons.
 * Built by hand rather than with toLocaleDateString, which writes
 * September as "Sept" in en-GB.
 */
function shortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  return `${DAYS[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function widenToFit(bookings: DiaryBooking[]): { closed: boolean; startMinutes: number; endMinutes: number } {
  let min = 24 * 60;
  let max = 0;
  for (const b of bookings) {
    const [sh, sm] = b.startTime.split(":").map(Number);
    const [eh, em] = b.endTime.split(":").map(Number);
    min = Math.min(min, sh * 60 + sm);
    max = Math.max(max, eh * 60 + em);
  }
  return { closed: false, startMinutes: Math.max(min - 30, 0), endMinutes: max + 30 };
}
