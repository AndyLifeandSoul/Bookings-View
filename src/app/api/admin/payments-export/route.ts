import { NextRequest, NextResponse } from "next/server";
import { csvCell } from "@/lib/csv";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { loadLedger, type LedgerStatusFilter } from "@/lib/reports/payments-ledger";
import { staffVenueIds } from "@/lib/staff/venue-access";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES: LedgerStatusFilter[] = ["all", "paid", "refunded", "awaiting", "failed"];

/**
 * The payments ledger as a CSV for the accounts, with the same filters as
 * Admin > Reports > Payments. Owners and managers only.
 *
 *   from, to   YYYY-MM-DD, both required
 *   by         "booking" (the default, as the Overview's download has always
 *              worked) or "paid" (by when the money arrived, UK days)
 *   status     all (default), paid, refunded, awaiting or failed
 *   venueId    one venue, or every venue when left out
 */
export async function GET(request: NextRequest) {
  const session = await getCurrentStaffSession();
  if (!session) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (session.role === "STAFF" || session.needsTwoStep) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const p = request.nextUrl.searchParams;
  const from = p.get("from") ?? "";
  const to = p.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to)) return NextResponse.json({ error: "Give from and to as YYYY-MM-DD." }, { status: 400 });
  const venueId = p.get("venueId") || undefined;
  const by = p.get("by") === "paid" ? "paid" : "booking";
  const status = (STATUSES as string[]).includes(p.get("status") ?? "") ? (p.get("status") as LedgerStatusFilter) : "all";

  const rows = await loadLedger({ scope: await staffVenueIds(session), venueId, from, to, by, status });
  const money = (pence: number) => (pence / 100).toFixed(2);
  const ukTime = (d: Date | null, timeZone: string) =>
    d ? new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(",", "") : "";

  const header = ["Paid at", "Requested at", "Venue", "Booking date", "Reference", "Guest", "What for", "Status", "Amount", "Refunded", "Net", "Payment reference"];
  const lines = rows.map((r) => [
    ukTime(r.paidAt, r.timezone),
    ukTime(r.requestedAt, r.timezone),
    r.venueName,
    r.bookingDate.toISOString().slice(0, 10),
    r.bookingRef ?? "",
    r.guest ?? "",
    r.whatFor,
    r.status,
    money(r.amountPence),
    money(r.refundedPence),
    money(r.netPence),
    r.reference ?? "",
  ]);
  const csv = [header, ...lines].map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="payments-${from}-to-${to}.csv"` },
  });
}
