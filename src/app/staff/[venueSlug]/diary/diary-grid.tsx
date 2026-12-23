"use client";

import type { DayBlock } from "@/lib/staff/day-notices";
import { OccasionBadge } from "@/components/occasion-badge";
import { occasionLabel } from "@/lib/bookings/occasions";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users2, LogIn, LogOut, ArrowRight, X, StickyNote, UtensilsCrossed, AlertTriangle, Star, ArrowLeftRight, Layers, MessageSquare } from "lucide-react";
import { moveBookingTable, swapBookingTables, type MoveResult } from "./actions";
import { checkInBooking, checkOutBooking, undoCheckOut } from "../bookings/[id]/actions";
import { buttonStyles } from "@/components/ui/button";
import { clock } from "@/lib/time/clock";
import { useStaffName } from "@/components/staff-name";

export interface DiaryTable {
  id: string;
  label: string;
  areaName: string | null;
  minCovers: number;
  maxCovers: number;
}

/** "2-4 seats", or "4 seats" when the table only takes one size. */
export function seatsLabel(t: Pick<DiaryTable, "minCovers" | "maxCovers">): string {
  return t.minCovers >= t.maxCovers ? `${t.maxCovers} seat${t.maxCovers === 1 ? "" : "s"}` : `${t.minCovers}-${t.maxCovers} seats`;
}

export interface DiaryBooking {
  id: string;
  customerName: string;
  partySize: number;
  status: string;
  startTime: string;
  endTime: string;
  bookingTypeName: string;
  /** Admin-set hex colour for this booking's type (see BookingType.color), null falls back to colourForBookingType()'s deterministic palette below. */
  bookingTypeColor: string | null;
  /** Every table this booking currently occupies, a combined booking shows up on each of its rows. */
  tableIds: string[];
  /** ISO string once staff have marked this booking arrived, else null, see Booking.checkedInAt. */
  checkedInAt: string | null;
  /** ISO string once staff have cleared this booking's table, else null, see Booking.checkedOutAt. A checked-out booking still occupies its row here (so staff can see what just left) but is excluded from every server-side conflict check. */
  checkedOutAt: string | null;
  /** Free-text note from the customer or whoever took the booking (allergy, high chair, wheelchair access, birthday, ...). Surfaced as a small badge on the block itself, not just buried in the full booking page, since a note nobody notices until service is the whole reason this field exists. */
  notes: string | null;
  /** Allergies or dietary needs, flagged on the block. */
  allergy: string | null;
  /** Occasion key (BIRTHDAY etc.), flagged on the block. */
  occasion: string | null;
  /** Tags on the guest's record, e.g. VIP or Regular. */
  tags?: string[];
  /** True once a customer has submitted a pre-order for this booking (Booking.preOrder), see the booking details page's Pre-order section. Same "surface it on the block, don't make staff open the booking to find out" reasoning as notes. */
  hasPreOrder: boolean;
  /** True when this booking has an unread INBOUND message (a customer reply staff haven't marked read). Drives the message icon on the sidebar row. */
  hasUnreadMessage: boolean;
  /** True when this booking has at least one captured (received) payment. Drives the payment icon on the sidebar row. */
  hasPayment: boolean;
}

/**
 * Small fixed palette a booking type's colour banner falls back to when no
 * admin colour has been set (BookingType.color is null), picked
 * deterministically from the booking type's own name so the same type
 * always gets the same fallback colour on every render, without needing a
 * colour actually stored anywhere.
 */
const FALLBACK_PALETTE = ["#7c3aed", "#0891b2", "#c2410c", "#15803d", "#be185d", "#4338ca", "#a16207", "#0f766e"];

function colourForBookingType(bookingTypeName: string, explicitColor: string | null): string {
  if (explicitColor) return explicitColor;
  let hash = 0;
  for (let i = 0; i < bookingTypeName.length; i++) hash = (hash * 31 + bookingTypeName.charCodeAt(i)) >>> 0;
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

/** Once a party is checked in, the block turns solid so staff can see at a glance who is here. */
const CHECKED_IN_COLORS = "bg-emerald-600 border-emerald-700 text-white";

const STATUS_COLORS: Record<string, string> = {
  CONFIRMED: "bg-green-100 border-green-300 text-green-900",
  PENDING_PAYMENT: "bg-amber-100 border-amber-300 text-amber-900",
  ENQUIRY: "bg-blue-100 border-blue-300 text-blue-900",
  COMPLETED: "bg-zinc-100 border-zinc-300 text-zinc-600",
  NO_SHOW: "bg-red-100 border-red-300 text-red-900",
};

/** Minutes since midnight, tolerant of the >=1440 overnight values this app's bookings use - see lib/bookings/time.ts. */
function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

interface DragPayload {
  bookingId: string;
  fromTableId: string | null;
  /** Where on the block it was grabbed (px from its left edge), so a sideways drop can move the time too. */
  grabOffsetPx?: number;
  startTime?: string;
}

/**
 * Zoom: how much of the day fits across the screen. "1 hr" for fine detail,
 * "4 hrs" for running service (the default), "Full day" for the whole
 * opening window at once with no sideways scrolling.
 */
type Zoom = "1h" | "4h" | "day";
const ZOOMS: { key: Zoom; label: string; hours: number | null }[] = [
  { key: "1h", label: "1 hr", hours: 1 },
  { key: "4h", label: "4 hrs", hours: 4 },
  { key: "day", label: "Full day", hours: null },
];
const ZOOM_KEY = "diary-zoom";
/** Before the grid has measured the screen: one hour is 240px. */
const FALLBACK_PX_PER_HOUR = 240;
/** A row's height, and the extra each additional booking sharing the table adds. */
const ROW_PX = 44;
const EXTRA_LANE_PX = 30;
/** Red stripes for times and tables that are closed off. */
const CLOSED_STRIPES = "repeating-linear-gradient(135deg, rgba(239,68,68,0.16) 0 6px, rgba(239,68,68,0.05) 6px 12px)";

/**
 * Bookings sharing one table at the same time (staff mid-shuffle) are laid
 * out in lanes, one above the other, instead of hiding each other.
 */
function laneLayout(rowBookings: DiaryBooking[]): { lane: Map<string, number>; lanes: number } {
  const sorted = [...rowBookings].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  const laneEnds: number[] = [];
  const lane = new Map<string, number>();
  for (const b of sorted) {
    const start = toMinutes(b.startTime);
    let i = laneEnds.findIndex((end) => end <= start);
    if (i === -1) i = laneEnds.length;
    laneEnds[i] = toMinutes(b.endTime);
    lane.set(b.id, i);
  }
  return { lane, lanes: Math.max(1, laneEnds.length) };
}
/** The table column (name and seats side by side), w-44. */
const TABLE_COL_PX = 176;
const hhmm = (m: number) => `${String(Math.floor((m / 60) % 24)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function DiaryGrid({
  venueId,
  venueSlug,
  tables,
  bookings,
  startMinutes,
  endMinutes,
  isToday,
  isLastNight = false,
  blocks = [],
  closedAreas = [],
  dateKey = "",
}: {
  venueId: string;
  venueSlug: string;
  tables: DiaryTable[];
  bookings: DiaryBooking[];
  startMinutes: number;
  endMinutes: number;
  /** Only draw the live "now" line (below) when the diary is actually showing today - the same line on a future or past date would just be misleading. */
  isToday: boolean;
  /** This diary is yesterday's: after midnight its late bookings are still running, so the now line shows there (at 24:30 and so on). */
  isLastNight?: boolean;
  /** No-arrivals times set in Admin (special dates), marked so staff don't seat new arrivals in them by hand. */
  blocks?: DayBlock[];
  /** Areas closed for the day (Admin, Tables & Areas): their rows are shaded red. */
  closedAreas?: string[];
  /** The diary's date, so the grid knows when to scroll itself to the right time again. */
  dateKey?: string;
}) {
  const router = useRouter();
  const staffName = useStaffName();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [dragOverTableId, setDragOverTableId] = useState<string | null>(null);
  const dragging = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<Zoom>("4h");
  // Each screen remembers its own zoom (a bar laptop and a kitchen tablet want different ones).
  useEffect(() => {
    function load() {
      try {
        const saved = window.localStorage.getItem(ZOOM_KEY);
        if (saved === "1h" || saved === "4h" || saved === "day") setZoom(saved);
      } catch {
        // Private browsing or blocked storage: stay on the default.
      }
    }
    load();
  }, []);
  function chooseZoom(z: Zoom) {
    setZoom(z);
    try {
      window.localStorage.setItem(ZOOM_KEY, z);
    } catch {
      // Not saved, still applied for now.
    }
  }
  /** Width the timeline has on screen (the grid minus the table column), measured so zoom fits the screen it's on. */
  const [viewport, setViewport] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setViewport(Math.max(0, el.clientWidth - TABLE_COL_PX));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [clashPrompt, setClashPrompt] = useState<{
    bookingId: string;
    customerName: string;
    fromTableId: string | null;
    toTableId: string;
    newStartTime?: string;
    actedBy: string;
    clash: NonNullable<MoveResult["clash"]>;
  } | null>(null);
  // Minutes-since-midnight for "right now", re-read every 30s so the line
  // creeps across the grid in real time rather than freezing at page load -
  // this is what turns the diary from a static plan into something that
  // reads as "this is happening right now", which is the actual job of a
  // front-of-house screen glanced at all day. null until mounted, so the
  // server-rendered markup never disagrees with the client on "now".
  const [nowMinutes, setNowMinutes] = useState<number | null>(null);
  useEffect(() => {
    if (!isToday && !isLastNight) return;
    function tick() {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [isToday, isLastNight]);
  const [popover, setPopover] = useState<{
    booking: DiaryBooking;
    /** The table row the block was tapped on (null for an unassigned booking), for "Move to". */
    fromTableId: string | null;
    x: number;
    y: number;
    /** Which side of the anchor block the popover sits on, so its little arrow can point back the other way. */
    placement: "below" | "above";
    /** Arrow's horizontal offset from the popover's own left edge, so it stays lined up with the block/chip that was clicked even after the popover itself gets nudged to stay on-screen. */
    arrowLeft: number;
  } | null>(null);
  const [isTogglingArrival, startArrivalTransition] = useTransition();

  // Keeps every screen up to date on its own (audit S1): new online
  // bookings, cancellations and changes made on another device appear
  // within 45 seconds, and straight away when the tab comes back into view.
  // Skipped while someone is mid-drag, has a booking open in the popover or
  // a change is saving, so the grid never shifts under their hand.
  const busy = useRef(false);
  useEffect(() => {
    busy.current = !!popover || !!clashPrompt || isPending || isTogglingArrival;
  }, [popover, clashPrompt, isPending, isTogglingArrival]);
  useEffect(() => {
    function refresh() {
      if (document.visibilityState !== "visible" || dragging.current || busy.current) return;
      router.refresh();
    }
    const id = window.setInterval(refresh, 45_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  // Closes the popover on Escape - the backdrop click handles the other
  // "close without acting" path, this covers keyboard users and the habit
  // of tapping Escape to back out of a small floating panel.
  useEffect(() => {
    if (!popover) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPopover(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [popover]);

  const span = Math.max(endMinutes - startMinutes, 60);
  // The zoom decides how many hours fit across the screen; a long day
  // (DV8, 12:00 to 02:00) scrolls sideways at "1 hr" and "4 hrs" instead of
  // squashing every gap together, and fits whole at "Full day".
  const zoomHours = ZOOMS.find((z) => z.key === zoom)?.hours ?? null;
  const hoursAcross = zoomHours == null ? span / 60 : Math.min(zoomHours, span / 60);
  const pxPerHour = viewport > 0 ? viewport / hoursAcross : FALLBACK_PX_PER_HOUR;
  const trackWidth = Math.max(Math.round((span / 60) * pxPerHour), viewport);
  // Time labels as close together as the zoom leaves room for.
  const labelEvery = pxPerHour >= 480 ? 15 : pxPerHour >= 140 ? 30 : pxPerHour >= 70 ? 60 : 120;
  const quarterMarks: number[] = [];
  for (let m = Math.ceil(startMinutes / 15) * 15; m <= endMinutes; m += 15) quarterMarks.push(m);

  // Checked-out parties have left: they come off the grid (they're still in
  // the list's Finished section, where a mistaken check-out can be undone).
  const gridBookings = bookings.filter((b) => !b.checkedOutAt);
  const unassigned = gridBookings.filter((b) => b.tableIds.length === 0);
  const closedAreaSet = new Set(closedAreas);

  // Open each day scrolled to where the action is: an hour before now on
  // tonight's diary, otherwise just before the first booking. Only when the
  // day changes, never while someone is working on the grid.
  const firstStart = gridBookings.reduce<number | null>((min, b) => {
    const m = toMinutes(b.startTime);
    return min == null || m < min ? m : min;
  }, null);
  const scrolledFor = useRef<string | null>(null);
  const autoScrolling = useRef(false);
  const lastManualScroll = useRef(0);
  const autoScrollEnd = useRef<number | undefined>(undefined);
  useEffect(() => {
    const el = scroller.current;
    const key = `${dateKey}|${startMinutes}|${endMinutes}|${zoom}`;
    if (!el || viewport === 0 || scrolledFor.current === key) return;
    if ((isToday || isLastNight) && nowMinutes === null) return; // wait for the clock
    scrolledFor.current = key;
    const now = isToday ? nowMinutes : isLastNight && nowMinutes != null && nowMinutes < 12 * 60 ? nowMinutes + 1440 : null;
    const target = now != null && now >= startMinutes && now <= endMinutes ? now - 60 : firstStart != null ? firstStart - 30 : startMinutes;
    autoScrolling.current = true;
    el.scrollLeft = Math.max(0, ((target - startMinutes) / 60) * pxPerHour);
  }, [dateKey, startMinutes, endMinutes, isToday, isLastNight, nowMinutes, firstStart, zoom, viewport, pxPerHour]);

  // Tonight's diary moves along with the clock: every tick it keeps "now"
  // about an hour in from the left, so the screen behind the bar never
  // needs scrolling during service. Someone scrolling it themselves pauses
  // this for three minutes, so it never yanks the grid away mid-look.
  useEffect(() => {
    const el = scroller.current;
    if (!el || nowMinutes === null || (!isToday && !isLastNight)) return;
    const now = isToday ? nowMinutes : nowMinutes < 12 * 60 ? nowMinutes + 1440 : null;
    if (now == null || now < startMinutes || now > endMinutes) return;
    if (Date.now() - lastManualScroll.current < 3 * 60_000) return;
    // An hour back from now, or a quarter of the view at "1 hr".
    const lead = Math.min(60, (hoursAcross * 60) / 4);
    const want = Math.max(0, ((now - lead - startMinutes) / 60) * pxPerHour);
    if (Math.abs(el.scrollLeft - want) < 4) return;
    autoScrolling.current = true;
    el.scrollTo({ left: want, behavior: "smooth" });
  }, [nowMinutes, isToday, isLastNight, startMinutes, endMinutes, pxPerHour, hoursAcross]);

  async function handleDrop(toTableId: string, e: React.DragEvent) {
    e.preventDefault();
    dragging.current = false;
    setDragOverTableId(null);
    const raw = e.dataTransfer.getData("text/plain");
    if (!raw) return;
    let payload: DragPayload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return;
    }
    // Dropping on a different table only ever moves the table: the time
    // stays exactly as it was, however far sideways the pointer drifted on
    // the way (a table move that also nudged the start time was a real
    // problem). Dragging along the same table's row is how the time moves,
    // snapped to 15 minutes.
    let newStartTime: string | undefined;
    const track = (e.currentTarget as HTMLElement).querySelector<HTMLElement>("[data-track]");
    if (payload.fromTableId === toTableId && track && payload.startTime && payload.grabOffsetPx != null) {
      const rect = track.getBoundingClientRect();
      const leftPx = e.clientX - rect.left - payload.grabOffsetPx;
      const minutes = Math.round((startMinutes + (leftPx / rect.width) * span) / 15) * 15;
      const current = toMinutes(payload.startTime);
      if (Math.abs(minutes - current) >= 15 && minutes >= 0) {
        // Kept past 24:00 for after-midnight starts (stored as 24:30 etc, so
        // the booking stays on the evening it belongs to).
        newStartTime = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      }
    }
    if (payload.fromTableId === toTableId && !newStartTime) return;
    await moveBooking(payload.bookingId, payload.fromTableId, toTableId, newStartTime);
  }

  /** Shared by drag and drop and the popover's "Move to" (the touch-friendly way, audit S6). */
  async function moveBooking(bookingId: string, fromTableId: string | null, toTableId: string, newStartTime?: string) {
    const actedBy = await staffName.ask();
    if (actedBy === null) return;
    setError(null);
    startTransition(async () => {
      const result = await moveBookingTable({ bookingId, fromTableId, toTableId, venueId, venueSlug, newStartTime, actedBy });
      if (!result.ok && result.clash) {
        // The table is taken then: ask whether to swap the two or share the table for now.
        const name = bookings.find((b) => b.id === bookingId)?.customerName ?? "This booking";
        setPopover(null);
        setClashPrompt({ bookingId, customerName: name, fromTableId, toTableId, newStartTime, actedBy, clash: result.clash });
      } else if (!result.ok) setError(result.error ?? "Couldn't move that booking.");
      else {
        setPopover(null);
        router.refresh();
      }
    });
  }

  function resolveClash(choice: "swap" | "share") {
    const p = clashPrompt;
    if (!p) return;
    setClashPrompt(null);
    startTransition(async () => {
      const result =
        choice === "swap" && p.fromTableId
          ? await swapBookingTables({ bookingId: p.bookingId, fromTableId: p.fromTableId, otherBookingId: p.clash.bookingId, toTableId: p.toTableId, venueId, venueSlug, actedBy: p.actedBy })
          : await moveBookingTable({ bookingId: p.bookingId, fromTableId: p.fromTableId, toTableId: p.toTableId, venueId, venueSlug, newStartTime: p.newStartTime, actedBy: p.actedBy, allowOverlap: true });
      if (!result.ok) setError(result.error ?? "Couldn't move that booking.");
      else router.refresh();
    });
  }

  const POPOVER_WIDTH = 240;
  const POPOVER_HEIGHT_ESTIMATE = 150;
  const ANCHOR_GAP = 6;

  /**
   * Anchored to the clicked block/chip's own on-screen position (not the
   * raw cursor coordinates) - this is a mouse-driven front-of-house tool,
   * never touchscreens, so staff should barely have to move the pointer
   * between "click the booking" and "click Check in": the popover pops out
   * flush against the block, arrow included, rather than appearing loose
   * in whatever part of the page the click happened to land. Flips above
   * the block when there isn't room below (bottom table rows), and only
   * nudges sideways/vertically the minimum needed to stay on-screen.
   */
  function openPopover(booking: DiaryBooking, e: React.MouseEvent<HTMLButtonElement>, fromTableId: string | null) {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();

    let placement: "below" | "above" = "below";
    let y = rect.bottom + ANCHOR_GAP;
    if (y + POPOVER_HEIGHT_ESTIMATE > window.innerHeight - 8) {
      placement = "above";
      y = rect.top - POPOVER_HEIGHT_ESTIMATE - ANCHOR_GAP;
    }

    let x = rect.left;
    if (x + POPOVER_WIDTH > window.innerWidth - 8) x = window.innerWidth - POPOVER_WIDTH - 8;
    x = Math.max(x, 8);

    // Where the arrow sits along the popover's top/bottom edge, kept under
    // the block's own horizontal centre (clamped inside the popover) so it
    // still visibly connects back to the block even after the x-nudge above.
    const arrowLeft = Math.min(Math.max(rect.left + rect.width / 2 - x, 18), POPOVER_WIDTH - 18);

    setPopover({ booking, fromTableId, x, y: Math.max(y, 8), placement, arrowLeft });
  }

  async function handleArrivalAction(booking: DiaryBooking) {
    const actedBy = await staffName.ask();
    if (actedBy === null) return;
    const fd = new FormData();
    fd.set("actedBy", actedBy);
    fd.set("id", booking.id);
    fd.set("venueId", venueId);
    fd.set("venueSlug", venueSlug);
    // Three states, three actions: not arrived yet -> check in; checked in
    // and still seated -> check out (this is what also flips status to
    // COMPLETED, see that action's doc comment); already checked out ->
    // undo, for the "wrong table, clicked check out by mistake" case.
    const action = booking.checkedOutAt ? undoCheckOut : booking.checkedInAt ? checkOutBooking : checkInBooking;
    startArrivalTransition(async () => {
      const result = await action(fd);
      if (result?.error) setError(result.error);
      else {
        setError(null);
        setPopover(null);
        router.refresh();
      }
    });
  }

  function pctLeft(minutes: number): number {
    return ((Math.max(minutes, startMinutes) - startMinutes) / span) * 100;
  }
  function pctWidth(start: number, end: number): number {
    const clampedStart = Math.max(start, startMinutes);
    const clampedEnd = Math.min(end, endMinutes);
    return Math.max(((clampedEnd - clampedStart) / span) * 100, 2);
  }

  // null outside the visible window (before service starts, after it ends,
  // or not viewing today at all) so nothing renders rather than pinning the
  // line to an edge and implying "now" is at the start/end of the day.
  const nowOnThisDiary =
    nowMinutes === null ? null : isToday ? nowMinutes : isLastNight && nowMinutes < 12 * 60 ? nowMinutes + 1440 : null;
  const nowLeftPct =
    // Only ever on today's diary. Moving from today to another day keeps
    // this component mounted with the last "now" still in state, which is
    // how the line used to follow you onto future days.
    nowOnThisDiary !== null && nowOnThisDiary >= startMinutes && nowOnThisDiary <= endMinutes ? pctLeft(nowOnThisDiary) : null;

  const visibleBlocks = blocks.filter((b) => b.endMinutes > startMinutes && b.startMinutes < endMinutes);

  function BookingBlock({
    booking,
    fromTableId,
    isPrimary,
    lane = 0,
    lanes = 1,
  }: {
    booking: DiaryBooking;
    fromTableId: string | null;
    /** Which lane of a shared row this block sits in, and how many lanes the row has. */
    lane?: number;
    lanes?: number;
    /**
     * A combined booking (tableIds.length > 1) shows on every table it
     * spans, but only its first/primary table gets the full-colour
     * treatment - every other table shows the same block muted and
     * outlined, the convention both ResDiary and Access Collins use for
     * multi-table bookings, so a busy diary doesn't read as two separate
     * unrelated bookings that happen to share a name.
     */
    isPrimary: boolean;
  }) {
    const checkInOutTitle = booking.checkedOutAt
      ? " · checked out, table free"
      : booking.checkedInAt
        ? " · checked in"
        : "";
    // The browser's hover box has no size limit, so a long note is cut short here. The full note is on the booking.
    const noteTitle = booking.notes ? ` · note: ${booking.notes.length > 160 ? `${booking.notes.slice(0, 157).trimEnd()}... (open the booking for the rest)` : booking.notes}` : "";
    const preOrderTitle = booking.hasPreOrder ? " · pre-order received" : "";
    const allergyTitle = booking.allergy ? ` · ALLERGY: ${booking.allergy}` : "";
    const occasionTitle = booking.occasion ? ` · ${occasionLabel(booking.occasion)}` : "";
    const tagTitle = booking.tags?.length ? ` · ${booking.tags.join(", ")}` : "";
    return (
      <button
        type="button"
        draggable
        onDragStart={(e) => {
          dragging.current = true;
          const grabOffsetPx = e.clientX - e.currentTarget.getBoundingClientRect().left;
          e.dataTransfer.setData(
            "text/plain",
            JSON.stringify({ bookingId: booking.id, fromTableId, grabOffsetPx, startTime: booking.startTime } satisfies DragPayload),
          );
        }}
        onDragEnd={() => {
          dragging.current = false;
        }}
        onClick={(e) => openPopover(booking, e, fromTableId)}
        title={`${booking.bookingTypeName} · ${booking.customerName} · ${booking.partySize} guests · ${clock(booking.startTime)}-${clock(booking.endTime)}${checkInOutTitle}${tagTitle}${allergyTitle}${occasionTitle}${noteTitle}${preOrderTitle}${booking.hasUnreadMessage ? " · Unread message" : ""}`}
        className={`absolute flex cursor-pointer flex-col overflow-clip rounded-md border text-left text-xs leading-tight shadow-sm transition-all duration-150 hover:z-10 hover:-translate-y-0.5 hover:shadow-md ${
          booking.checkedInAt ? CHECKED_IN_COLORS : (STATUS_COLORS[booking.status] ?? "bg-zinc-100 border-zinc-300 text-zinc-700")
        } ${lanes > 1 ? "ring-2 ring-red-500" : ""} ${!isPrimary ? "opacity-60 saturate-50" : ""}`}
        style={{
          left: `${pctLeft(toMinutes(booking.startTime))}%`,
          width: `${pctWidth(toMinutes(booking.startTime), toMinutes(booking.endTime))}%`,
          top: `calc(${(lane / lanes) * 100}% + 2px)`,
          height: `calc(${100 / lanes}% - 4px)`,
        }}
      >
        <span
          className="flex items-center justify-between gap-1 px-2 py-px text-[10px] font-semibold leading-tight text-white"
          style={{ background: colourForBookingType(booking.bookingTypeName, booking.bookingTypeColor) }}
        >
          {/* Sticks beside the table names when the block starts off to the left, so a running booking still shows who it is. */}
          <span className="sticky left-[184px] truncate">{!isPrimary ? `↳ ${booking.bookingTypeName}` : booking.bookingTypeName}</span>
          <span className="flex shrink-0 items-center gap-1">
            {booking.hasUnreadMessage && <MessageSquare className="h-2.5 w-2.5" strokeWidth={2.75} aria-label="Unread message" />}
            {booking.allergy && <AlertTriangle className="h-2.5 w-2.5" strokeWidth={2.75} aria-label="Allergy" />}
            {booking.tags?.includes("VIP") && <Star className="h-2.5 w-2.5" strokeWidth={2.75} aria-label="VIP" />}
            {booking.hasPreOrder && <UtensilsCrossed className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />}
            {booking.notes && <StickyNote className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />}
            {booking.checkedOutAt ? (
              <span className="rounded-sm bg-black/30 px-1">OUT</span>
            ) : booking.checkedInAt ? (
              <span className="rounded-sm bg-black/30 px-1">IN</span>
            ) : null}
          </span>
        </span>
        <span className="flex flex-1 items-center overflow-clip whitespace-nowrap px-2">
          {/* The name comes first and keeps its room on a narrow block (zoomed out); size, time and occasion give way. */}
          <span className="sticky left-[184px] flex min-w-0 items-center gap-1.5">
            <span className="max-w-full shrink-0 truncate font-medium">{booking.customerName}</span>
            <span className="min-w-0 shrink truncate opacity-80">
              {booking.partySize} · {clock(booking.startTime)}
            </span>
            {isPrimary && booking.occasion && (
              <span className="flex min-w-0 shrink overflow-hidden">
                <OccasionBadge occasion={booking.occasion} size="xs" />
              </span>
            )}
          </span>
        </span>
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p className="animate-in rounded-lg border border-red-100 bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger-soft-text)]">
          {error}
        </p>
      )}
      {isPending && (
        <p className="flex items-center gap-1.5 text-xs text-zinc-400">
          <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.4 0 0 5.4 0 12h4Z" />
          </svg>
          Saving…
        </p>
      )}

      {unassigned.length > 0 && (
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700">
            <Users2 className="h-3.5 w-3.5 text-zinc-400" strokeWidth={2.25} />
            Unassigned
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {unassigned.map((booking) => (
              <button
                key={booking.id}
                type="button"
                draggable
                onDragStart={(e) => {
                  dragging.current = true;
                  e.dataTransfer.setData(
                    "text/plain",
                    JSON.stringify({ bookingId: booking.id, fromTableId: null } satisfies DragPayload),
                  );
                }}
                onDragEnd={() => {
                  dragging.current = false;
                }}
                onClick={(e) => openPopover(booking, e, null)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md ${STATUS_COLORS[booking.status] ?? "bg-zinc-100 border-zinc-300 text-zinc-700"}`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: colourForBookingType(booking.bookingTypeName, booking.bookingTypeColor) }}
                  title={booking.bookingTypeName}
                />
                <span className="font-medium">{booking.customerName}</span> · {booking.partySize} ·{" "}
                {clock(booking.startTime)}-{clock(booking.endTime)}
                {booking.hasPreOrder && <UtensilsCrossed className="h-3 w-3 shrink-0 opacity-60" strokeWidth={2.25} />}
                {booking.notes && <StickyNote className="h-3 w-3 shrink-0 opacity-60" strokeWidth={2.25} />}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm border border-green-300 bg-green-100" /> Booked
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm border border-emerald-700 bg-emerald-600" /> Checked in
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm border border-red-300" style={{ backgroundImage: CLOSED_STRIPES }} /> Closed or no arrivals
          </span>
        </div>
        <div role="group" aria-label="Zoom" className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 text-xs font-medium shadow-sm">
          {ZOOMS.map((z) => (
            <button
              key={z.key}
              type="button"
              aria-pressed={zoom === z.key}
              onClick={() => chooseZoom(z.key)}
              className={`rounded-md px-2.5 py-1 transition-colors ${zoom === z.key ? "bg-[var(--accent)] text-white" : "text-zinc-600 hover:bg-zinc-100"}`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrolls both ways inside its own box, so the times along the top
          and the tables down the side stay in view (sticky) wherever you are. */}
      <div
        ref={scroller}
        onScroll={() => {
          if (popover) setPopover(null);
          // Scrolls the grid makes itself (above) don't count as someone looking around.
          if (autoScrolling.current) {
            window.clearTimeout(autoScrollEnd.current);
            autoScrollEnd.current = window.setTimeout(() => (autoScrolling.current = false), 800);
          } else {
            lastManualScroll.current = Date.now();
          }
        }}
        className="diary-scroll isolate max-h-[calc(100dvh-var(--topbar-h,3.75rem)-4.25rem)] overflow-auto overscroll-contain rounded-2xl border border-zinc-200/80 bg-white [box-shadow:var(--shadow-sm)]"
      >
        <div className="min-w-full" style={{ width: TABLE_COL_PX + trackWidth }}>
          {/* Time axis */}
          <div className="sticky top-0 z-30 flex border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
            <div className="sticky left-0 z-40 flex w-44 shrink-0 items-center border-r border-zinc-200 bg-zinc-50 px-2 font-medium text-zinc-600">
              <span className="flex-1">Table</span>
              <span className="w-12 text-right">Seats</span>
            </div>
            <div className="relative h-9 flex-none" style={{ width: trackWidth }}>
              {quarterMarks.map((m) =>
                m % labelEvery === 0 ? (
                  <span
                    key={m}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 tabular-nums ${m % 60 === 0 ? "font-semibold text-zinc-800" : "text-[10px] font-medium text-zinc-500"}`}
                    style={{ left: `${pctLeft(m)}%` }}
                  >
                    {hhmm(m)}
                  </span>
                ) : (
                  <span key={m} className={`absolute bottom-0 w-px ${m % 60 === 0 ? "h-3 bg-zinc-500" : "h-1.5 bg-zinc-400"}`} style={{ left: `${pctLeft(m)}%` }} />
                ),
              )}
              {visibleBlocks.map((b, i) => (
                <span
                  key={`bh${i}`}
                  title={b.label}
                  className="absolute inset-y-1 flex items-center justify-center overflow-hidden rounded bg-red-100 px-1 text-[10px] font-semibold text-red-700 ring-1 ring-red-300"
                  style={{ left: `${pctLeft(b.startMinutes)}%`, width: `${pctWidth(b.startMinutes, b.endMinutes)}%` }}
                >
                  <span className="truncate">{b.label}</span>
                </span>
              ))}
              {/* The live "now" marker's label, sitting in the header so it
                  reads once rather than sixteen times down every row. */}
              {nowLeftPct !== null && (
                <span
                  className="absolute top-1.5 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[var(--now-line)] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm"
                  style={{ left: `${nowLeftPct}%` }}
                >
                  <span className="h-1 w-1 rounded-full bg-white" />
                  Now
                </span>
              )}
            </div>
          </div>

          {tables.map((table, i) => {
            const rowBookings = gridBookings.filter((b) => b.tableIds.includes(table.id));
            const { lane, lanes } = laneLayout(rowBookings);
            const areaClosed = !!table.areaName && closedAreaSet.has(table.areaName);
            // Tables come in fill order, grouped by area: a thin band names the area once instead of on every row.
            const newArea = table.areaName && table.areaName !== tables[i - 1]?.areaName;
            return (
              <Fragment key={table.id}>
              {newArea && (
                <div className="flex border-b border-zinc-200 bg-zinc-50/70">
                  <div className="sticky left-0 z-20 flex w-44 shrink-0 items-center gap-1.5 bg-zinc-50 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <span className="truncate">{table.areaName}</span>
                    {areaClosed && <span className="shrink-0 rounded bg-red-100 px-1 py-px normal-case tracking-normal text-red-700">Closed today</span>}
                  </div>
                  <div className="flex-none" style={{ width: trackWidth }} />
                </div>
              )}
              <div
                className={`flex border-b border-zinc-200 transition-colors last:border-0 ${
                  dragOverTableId === table.id ? "bg-[var(--accent-soft)]" : lanes > 1 ? "bg-red-50" : "hover:bg-zinc-50/60"
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverTableId(table.id);
                }}
                onDragLeave={() => setDragOverTableId((cur) => (cur === table.id ? null : cur))}
                onDrop={(e) => handleDrop(table.id, e)}
              >
                <div
                  className="sticky left-0 z-20 flex w-44 shrink-0 items-center gap-2 border-r border-zinc-200 bg-white px-2 text-sm"
                  title={`${table.label}, ${seatsLabel(table)}${table.areaName ? `, ${table.areaName}` : ""}`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium text-zinc-900">{table.label}</span>
                  {lanes > 1 && (
                    <span title="More than one booking on this table at once" className="flex shrink-0 items-center gap-0.5 rounded bg-red-600 px-1 py-px text-[10px] font-semibold text-white">
                      <Layers className="h-2.5 w-2.5" strokeWidth={2.5} />
                      {lanes}
                    </span>
                  )}
                  <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-zinc-500">
                    {table.minCovers >= table.maxCovers ? table.maxCovers : `${table.minCovers}-${table.maxCovers}`}
                  </span>
                </div>
                <div data-track className="relative flex-none" style={{ width: trackWidth, height: ROW_PX + EXTRA_LANE_PX * (lanes - 1) }}>
                  {quarterMarks.map((m) => (
                    <div
                      key={m}
                      className={`absolute top-0 bottom-0 w-px ${m % 60 === 0 ? "bg-zinc-300" : m % 30 === 0 ? "bg-zinc-200" : "bg-zinc-100"}`}
                      style={{ left: `${pctLeft(m)}%` }}
                    />
                  ))}
                  {areaClosed ? (
                    <div aria-hidden className="absolute inset-0" style={{ backgroundImage: CLOSED_STRIPES }} />
                  ) : (
                    visibleBlocks.map((b, i) => (
                      <div
                        key={`b${i}`}
                        aria-hidden
                        className="absolute inset-y-0 border-x border-red-300"
                        style={{ left: `${pctLeft(b.startMinutes)}%`, width: `${pctWidth(b.startMinutes, b.endMinutes)}%`, backgroundImage: CLOSED_STRIPES }}
                      />
                    ))
                  )}
                  {/* Live "now" line - the single biggest reason a diary
                      screen glanced at across a shift should feel alive
                      rather than like a static printed floor plan. Drawn
                      per-row (not once over the whole table) since each
                      row has its own local time-axis coordinate space. */}
                  {nowLeftPct !== null && (
                    <div
                      className="absolute top-0 bottom-0 z-[5] w-px bg-[var(--now-line)]"
                      style={{ left: `${nowLeftPct}%` }}
                    />
                  )}
                  {rowBookings.map((booking) => (
                    <BookingBlock
                      key={`${booking.id}-${table.id}`}
                      booking={booking}
                      fromTableId={table.id}
                      isPrimary={table.id === booking.tableIds[0]}
                      lane={lane.get(booking.id) ?? 0}
                      lanes={lanes}
                    />
                  ))}
                </div>
              </div>
              </Fragment>
            );
          })}
        </div>
      </div>

      {clashPrompt &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/30 p-4" onClick={() => setClashPrompt(null)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="clash-title"
              className="animate-in w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-4 [box-shadow:var(--shadow-lg)]"
              onClick={(e) => e.stopPropagation()}
            >
              <p id="clash-title" className="text-sm font-semibold text-zinc-900">
                {clashPrompt.clash.tableLabel} is taken then
              </p>
              <p className="mt-1 text-sm text-zinc-600">
                {clashPrompt.clash.customerName} is on {clashPrompt.clash.tableLabel} {clock(clashPrompt.clash.startTime)}-{clock(clashPrompt.clash.endTime)}. What would you like to do with {clashPrompt.customerName}?
              </p>
              <div className="mt-4 flex flex-col gap-2">
                {clashPrompt.clash.canSwap && (
                  <button type="button" onClick={() => resolveClash("swap")} className={buttonStyles("primary", "sm", "w-full justify-center")}>
                    <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Swap their tables
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => resolveClash("share")}
                  className={buttonStyles(clashPrompt.clash.canSwap ? "secondary" : "primary", "sm", "w-full justify-center")}
                >
                  <Layers className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Put both on {clashPrompt.clash.tableLabel} for now
                </button>
                <button type="button" onClick={() => setClashPrompt(null)} className={buttonStyles("ghost", "sm", "w-full justify-center")}>
                  Cancel
                </button>
              </div>
              {!clashPrompt.clash.canSwap && (
                <p className="mt-3 text-xs text-zinc-500">The table shows red until one of them is moved off it.</p>
              )}
            </div>
          </div>,
          document.body,
        )}

      {popover &&
        createPortal(
          <>
            {/* Full-screen transparent backdrop - click anywhere outside the
                popover to dismiss it without acting, same as tapping Escape. */}
            <div className="fixed inset-0 z-40" onClick={() => setPopover(null)} />
          <div
            className="animate-in fixed z-50 w-60 overflow-visible rounded-xl border border-zinc-200 bg-white [box-shadow:var(--shadow-lg)]"
            style={{ left: popover.x, top: popover.y }}
          >
            {/* The little pointer that makes this read as "popped out of"
                the block/chip that was clicked, rather than a dialog that
                happens to be nearby - a rotated square, half tucked under
                the card's own border so the seam disappears. */}
            <div
              className={`absolute h-2.5 w-2.5 rotate-45 border-zinc-200 bg-white ${
                popover.placement === "below"
                  ? "-top-[5px] border-t border-l"
                  : "-bottom-[5px] border-b border-r"
              }`}
              style={{ left: popover.arrowLeft - 5 }}
            />
            <div className="flex items-start justify-between gap-2 border-b border-zinc-100 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">{popover.booking.customerName}</p>
                <p className="text-xs text-zinc-500">
                  {popover.booking.partySize} guests · {clock(popover.booking.startTime)}-{clock(popover.booking.endTime)} ·{" "}
                  {popover.booking.bookingTypeName}
                </p>
                {popover.booking.occasion && <OccasionBadge occasion={popover.booking.occasion} className="mt-1.5" />}
                {popover.booking.allergy && (
                  <p className="mt-1.5 flex items-start gap-1 rounded bg-amber-50 px-1.5 py-1 text-xs font-medium text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2.5} />
                    <span className="line-clamp-2">{popover.booking.allergy}</span>
                  </p>
                )}
                {popover.booking.hasPreOrder && (
                  <p className="mt-1 flex items-center gap-1 rounded-md bg-[var(--success-soft)] px-1.5 py-1 text-xs text-[var(--success-soft-text)]">
                    <UtensilsCrossed className="h-3 w-3 shrink-0" strokeWidth={2.25} />
                    Pre-order received
                  </p>
                )}
                {popover.booking.notes && (
                  <p className="mt-1 flex items-start gap-1 rounded-md bg-[var(--warning-soft)] px-1.5 py-1 text-xs text-[var(--warning-soft-text)]">
                    <StickyNote className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2.25} />
                    <span className="line-clamp-2">{popover.booking.notes}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPopover(null)}
                className="shrink-0 rounded-md p-0.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <div className="flex flex-col gap-1.5 p-2">
              <button
                type="button"
                disabled={isTogglingArrival}
                onClick={() => handleArrivalAction(popover.booking)}
                className={buttonStyles("primary", "sm", "w-full justify-center")}
              >
                {popover.booking.checkedOutAt ? (
                  <>
                    <LogIn className="h-3.5 w-3.5" strokeWidth={2.25} />
                    {isTogglingArrival ? "Undoing…" : "Undo check-out"}
                  </>
                ) : popover.booking.checkedInAt ? (
                  <>
                    <LogOut className="h-3.5 w-3.5" strokeWidth={2.25} />
                    {isTogglingArrival ? "Checking out…" : "Check out"}
                  </>
                ) : (
                  <>
                    <LogIn className="h-3.5 w-3.5" strokeWidth={2.25} />
                    {isTogglingArrival ? "Checking in…" : "Check in"}
                  </>
                )}
              </button>
              {/* Tap-to-move: the same move as dragging, for phones and
                  tablets where dragging a block doesn't work (audit S6). */}
              <label className="flex items-center gap-2 rounded-md border border-zinc-200 px-2 py-1 text-xs text-zinc-600">
                <span className="shrink-0">{popover.fromTableId ? "Move to" : "Seat at"}</span>
                <select
                  aria-label={popover.fromTableId ? "Move to table" : "Seat at table"}
                  value=""
                  disabled={isPending}
                  onChange={(e) => {
                    if (e.target.value) void moveBooking(popover.booking.id, popover.fromTableId, e.target.value);
                  }}
                  className="min-w-0 flex-1 rounded border-0 bg-transparent py-1 text-sm text-zinc-900 focus:ring-0"
                >
                  <option value="">{isPending ? "Moving…" : "Choose a table"}</option>
                  {tables
                    .filter((t) => t.id !== popover.fromTableId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} ({seatsLabel(t)}
                        {t.areaName ? `, ${t.areaName}` : ""})
                      </option>
                    ))}
                </select>
              </label>
              <Link
                href={`/staff/${venueSlug}/bookings/${popover.booking.id}`}
                className={buttonStyles("ghost", "sm", "w-full justify-center")}
              >
                View details
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
              </Link>
            </div>
          </div>
          </>,
          document.body,
        )}
    </div>
  );
}
