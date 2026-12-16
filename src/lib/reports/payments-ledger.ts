import { prisma } from "@/lib/db/client";
import { venueWhere, type VenueScope } from "@/lib/staff/venue-access";

/**
 * The payments ledger (Admin > Reports > Payments, and its CSV): every
 * payment taken or requested through BookMeIn, one row each, with what it
 * was for, how much, what's been refunded and when it was paid. Shared by
 * the page and the download so the two always agree.
 */

export type LedgerDateBy = "paid" | "booking";
export type LedgerStatusFilter = "all" | "paid" | "refunded" | "awaiting" | "failed";

export interface LedgerRow {
  id: string;
  bookingId: string | null;
  venueName: string;
  venueSlug: string;
  timezone: string;
  bookingRef: string | null;
  guest: string | null;
  bookingDate: Date;
  /** When the money arrived; null while a request is unpaid. */
  paidAt: Date | null;
  requestedAt: Date;
  whatFor: string;
  status: LedgerStatus;
  amountPence: number;
  refundedPence: number;
  /** What's actually been kept: paid minus refunded, nothing for unpaid or failed. */
  netPence: number;
  reference: string | null;
}

export type LedgerStatus = "Paid" | "Part refunded" | "Refunded" | "Card held" | "Awaiting payment" | "Cancelled" | "Failed";

const PURPOSE: Record<string, string> = { DEPOSIT: "Deposit", BALANCE: "Balance", FULL: "Paid in full", NO_SHOW_FEE: "No-show fee" };

/** What a payment was for, in plain words. Extra guests and private hire stages are told apart from ordinary deposits. */
export function whatFor(p: { purpose: string; isAmendment: boolean; stageLabel: string | null }): string {
  if (p.isAmendment) return "Extra guests";
  if (p.stageLabel) return p.stageLabel;
  return PURPOSE[p.purpose] ?? p.purpose;
}

/** The provider's status as people say it. A payment counts as money in once captured; refunds can be partial. */
export function ledgerStatus(status: string, amountPence: number, refundedPence: number): LedgerStatus {
  if (status === "CAPTURED" || status === "REFUNDED") {
    if (refundedPence >= amountPence && refundedPence > 0) return "Refunded";
    if (refundedPence > 0) return "Part refunded";
    return "Paid";
  }
  if (status === "AUTHORIZED") return "Card held";
  if (status === "CREATED") return "Awaiting payment";
  if (status === "FAILED") return "Failed";
  return "Cancelled";
}

export function netPence(status: LedgerStatus, amountPence: number, refundedPence: number): number {
  return status === "Paid" || status === "Part refunded" || status === "Refunded" ? Math.max(0, amountPence - refundedPence) : 0;
}

export function matchesStatus(filter: LedgerStatusFilter, status: LedgerStatus): boolean {
  switch (filter) {
    case "paid":
      return status === "Paid" || status === "Part refunded";
    case "refunded":
      return status === "Refunded" || status === "Part refunded";
    case "awaiting":
      return status === "Awaiting payment" || status === "Card held";
    case "failed":
      return status === "Failed" || status === "Cancelled";
    default:
      return true;
  }
}

export interface LedgerTotals {
  takenPence: number;
  refundedPence: number;
  netPence: number;
  awaitingPence: number;
  count: number;
}

export function totals(rows: LedgerRow[]): LedgerTotals {
  const t: LedgerTotals = { takenPence: 0, refundedPence: 0, netPence: 0, awaitingPence: 0, count: rows.length };
  for (const r of rows) {
    if (r.status === "Paid" || r.status === "Part refunded" || r.status === "Refunded") {
      t.takenPence += r.amountPence;
      t.refundedPence += r.refundedPence;
      t.netPence += r.netPence;
    } else if (r.status === "Awaiting payment") {
      t.awaitingPence += r.amountPence;
    }
  }
  return t;
}

/** Minutes a time zone is ahead of UTC at a moment (60 for London in summer). */
function offsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const local = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"));
  return Math.round((local - at.getTime()) / 60000);
}

/** The UTC moment a UK day (YYYY-MM-DD) starts, so "paid on 1 July" means the UK's 1 July, not UTC's. */
export function ukDayStart(ymd: string): Date {
  const guess = new Date(`${ymd}T00:00:00.000Z`);
  return new Date(guess.getTime() - offsetMinutes("Europe/London", guess) * 60000);
}

function nextDay(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** At most this many rows on screen; the totals and the CSV always cover everything. */
export const LEDGER_SCREEN_LIMIT = 500;

export async function loadLedger(opts: { scope: VenueScope; venueId?: string; from: string; to: string; by: LedgerDateBy; status: LedgerStatusFilter }): Promise<LedgerRow[]> {
  const venue = venueWhere(opts.scope, opts.venueId);
  const dateWhere =
    opts.by === "booking"
      ? { bookingDate: { gte: new Date(`${opts.from}T00:00:00.000Z`), lte: new Date(`${opts.to}T00:00:00.000Z`) } }
      : (() => {
          const range = { gte: ukDayStart(opts.from), lt: ukDayStart(nextDay(opts.to)) };
          // Paid ones by when they were paid; unpaid requests by when they were sent.
          return { OR: [{ capturedAt: range }, { capturedAt: null, createdAt: range }] };
        })();
  const payments = await prisma.payment.findMany({
    where: { ...venue, ...dateWhere },
    orderBy: [{ capturedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 5000,
    select: {
      id: true,
      bookingId: true,
      bookingDate: true,
      purpose: true,
      status: true,
      amountInPence: true,
      refundedAmountInPence: true,
      createdAt: true,
      capturedAt: true,
      providerPaymentIntentId: true,
      amendment: { select: { id: true } },
      venue: { select: { name: true, slug: true, timezone: true } },
      booking: { select: { bookingRef: true, customerName: true } },
    },
  });
  const stages = await prisma.bookingPaymentStage.findMany({
    where: { paymentId: { in: payments.map((p) => p.id) } },
    select: { paymentId: true, label: true },
  });
  const stageLabel = new Map(stages.map((s) => [s.paymentId, s.label]));

  const rows: LedgerRow[] = payments.map((p) => {
    const status = ledgerStatus(p.status, p.amountInPence, p.refundedAmountInPence);
    return {
      id: p.id,
      bookingId: p.bookingId,
      venueName: p.venue.name,
      venueSlug: p.venue.slug,
      timezone: p.venue.timezone,
      bookingRef: p.booking?.bookingRef ?? null,
      guest: p.booking?.customerName ?? null,
      bookingDate: p.bookingDate,
      paidAt: p.capturedAt,
      requestedAt: p.createdAt,
      whatFor: whatFor({ purpose: p.purpose, isAmendment: !!p.amendment, stageLabel: stageLabel.get(p.id) ?? null }),
      status,
      amountPence: p.amountInPence,
      refundedPence: p.refundedAmountInPence,
      netPence: netPence(status, p.amountInPence, p.refundedAmountInPence),
      reference: p.providerPaymentIntentId,
    };
  });
  return rows.filter((r) => matchesStatus(opts.status, r.status));
}

/**
 * Money taken for bookings that haven't happened yet (from today on, still
 * going ahead): not really income until the booking takes place. No-show
 * fees aren't included, they're charged after the event.
 */
export async function heldForUpcoming(scope: VenueScope, venueId: string | undefined, today: string): Promise<{ pence: number; bookings: number }> {
  const payments = await prisma.payment.findMany({
    where: {
      ...venueWhere(scope, venueId),
      status: "CAPTURED",
      purpose: { not: "NO_SHOW_FEE" },
      bookingDate: { gte: new Date(`${today}T00:00:00.000Z`) },
      booking: { status: { in: ["CONFIRMED", "PENDING_PAYMENT", "ENQUIRY"] } },
    },
    select: { bookingId: true, amountInPence: true, refundedAmountInPence: true },
  });
  return {
    pence: payments.reduce((sum, p) => sum + Math.max(0, p.amountInPence - p.refundedAmountInPence), 0),
    bookings: new Set(payments.map((p) => p.bookingId)).size,
  };
}
