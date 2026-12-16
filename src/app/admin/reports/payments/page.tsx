import Link from "next/link";
import { Download } from "lucide-react";
import { LEDGER_SCREEN_LIMIT, heldForUpcoming, loadLedger, totals, type LedgerDateBy, type LedgerStatus, type LedgerStatusFilter } from "@/lib/reports/payments-ledger";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReportTabs } from "../report-tabs";
import { RangeForm } from "./range-form";
import { requireAdminScope } from "@/lib/admin/require-admin-venue";

export const dynamic = "force-dynamic";

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
  { key: "month", label: "This month" },
  { key: "lastmonth", label: "Last month" },
  { key: "next30", label: "Next 30 days" },
] as const;
const STATUSES: { key: LedgerStatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "paid", label: "Paid" },
  { key: "refunded", label: "Refunded" },
  { key: "awaiting", label: "Awaiting payment" },
  { key: "failed", label: "Failed or cancelled" },
];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today in the UK, as YYYY-MM-DD. */
function ukToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}
function shift(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function range(period: string, today: string): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  const monthStart = (yy: number, mm: number) => new Date(Date.UTC(yy, mm - 1, 1)).toISOString().slice(0, 10);
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "7":
      return { from: shift(today, -6), to: today };
    case "month":
      return { from: monthStart(y, m), to: shift(monthStart(y, m + 1), -1) };
    case "lastmonth":
      return { from: monthStart(y, m - 1), to: shift(monthStart(y, m), -1) };
    case "next30":
      return { from: today, to: shift(today, 29) };
    default:
      return { from: shift(today, -29), to: today };
  }
}
function pounds(p: number): string {
  return `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function shortDate(ymd: string): string {
  return new Date(`${ymd}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function when(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(at).replace(",", "");
}

const STATUS_STYLE: Record<LedgerStatus, string> = {
  Paid: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "Part refunded": "bg-amber-50 text-amber-900 ring-amber-200",
  Refunded: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  "Card held": "bg-sky-50 text-sky-800 ring-sky-200",
  "Awaiting payment": "bg-sky-50 text-sky-800 ring-sky-200",
  Cancelled: "bg-zinc-100 text-zinc-500 ring-zinc-200",
  Failed: "bg-red-50 text-red-800 ring-red-200",
};

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "accent" }) {
  return (
    <Card className={`flex flex-col gap-0.5 ${tone === "accent" ? "ring-1 ring-[var(--accent)]/30" : ""}`}>
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</span>
      <span className="text-2xl font-semibold tabular-nums text-zinc-900">{value}</span>
      {note && <span className="text-xs text-zinc-500">{note}</span>}
    </Card>
  );
}

/**
 * Admin > Reports > Payments: the payments ledger. Every payment taken or
 * requested through BookMeIn, newest first, with what it was for, the
 * amount, refunds and when it was paid; filters for venue, dates (by when
 * it was paid or by the booking's date) and status; totals for whatever is
 * showing; and the money held for bookings that haven't happened yet.
 * Owners and managers only (the /admin gate).
 */
export default async function PaymentsLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ venueId?: string; period?: string; from?: string; to?: string; by?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const { scope, venues } = await requireAdminScope();
  const venueId = venues.some((v) => v.id === sp.venueId) ? sp.venueId : undefined;
  const today = ukToday();
  const custom = sp.period === "custom" && DATE.test(sp.from ?? "") && DATE.test(sp.to ?? "");
  const period = custom ? "custom" : PERIODS.some((p) => p.key === sp.period) ? sp.period! : "30";
  let { from, to } = custom ? { from: sp.from!, to: sp.to! } : range(period, today);
  if (from > to) [from, to] = [to, from];
  const by: LedgerDateBy = sp.by === "booking" ? "booking" : "paid";
  const status: LedgerStatusFilter = STATUSES.some((s) => s.key === sp.status) ? (sp.status as LedgerStatusFilter) : "all";

  const [rows, held] = await Promise.all([loadLedger({ scope, venueId, from, to, by, status }), heldForUpcoming(scope, venueId, today)]);
  const t = totals(rows);
  const shown = rows.slice(0, LEDGER_SCREEN_LIMIT);

  const base = { venueId, period, from: custom ? from : undefined, to: custom ? to : undefined, by: by === "booking" ? "booking" : undefined, status: status === "all" ? undefined : status };
  const q = (p: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ ...base, ...p }).filter(([, v]) => v) as [string, string][]).toString();
    return `/admin/reports/payments${s ? `?${s}` : ""}`;
  };
  const csv = `/api/admin/payments-export?${new URLSearchParams({ ...(venueId ? { venueId } : {}), from, to, by, status }).toString()}`;
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-medium ${on ? "bg-zinc-900 text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"}`;
  const accentChip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-medium ${on ? "bg-[var(--accent)] text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"}`;

  return (
    <div className="animate-in mx-auto max-w-screen-2xl px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Reports</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {venueId ? venues.find((v) => v.id === venueId)?.name : "All venues"}, payments {by === "paid" ? "made" : "for bookings"} {from === to ? `on ${shortDate(from)}` : `from ${shortDate(from)} to ${shortDate(to)}`}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ReportTabs active="payments" venueId={venueId} />
          <a href={csv} className={buttonStyles("secondary", "sm")}>
            <Download className="h-3.5 w-3.5" strokeWidth={2.25} />
            Download CSV
          </a>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Link href={q({ venueId: undefined })} className={chip(!venueId)}>
            All venues
          </Link>
          {venues.map((v) => (
            <Link key={v.id} href={q({ venueId: v.id })} className={chip(venueId === v.id)}>
              {v.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIODS.map((p) => (
            <Link key={p.key} href={q({ period: p.key, from: undefined, to: undefined })} className={accentChip(period === p.key)}>
              {p.label}
            </Link>
          ))}
          <RangeForm from={from} to={to} keep={{ venueId, by: base.by, status: base.status }} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="group" aria-label="Dates by" className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 text-sm">
            <span className="px-2 text-zinc-500">Dates by</span>
            {(["paid", "booking"] as const).map((k) => (
              <Link
                key={k}
                href={q({ by: k === "booking" ? "booking" : undefined })}
                className={`rounded-md px-2.5 py-1 font-medium ${by === k ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200" : "text-zinc-600 hover:text-zinc-900"}`}
              >
                {k === "paid" ? "When paid" : "Booking date"}
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map((s) => (
              <Link key={s.key} href={q({ status: s.key === "all" ? undefined : s.key })} className={chip(status === s.key)}>
                {s.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Taken" value={pounds(t.takenPence)} note={`${t.count} ${t.count === 1 ? "payment" : "payments"} listed`} />
        <Stat label="Refunded" value={pounds(t.refundedPence)} />
        <Stat label="Net" value={pounds(t.netPence)} note="Taken minus refunds" />
        <Stat label="Awaiting payment" value={pounds(t.awaitingPence)} note="Links sent, not paid yet" />
        <Stat label="Held for upcoming bookings" value={pounds(held.pence)} note={`${held.bookings} ${held.bookings === 1 ? "booking" : "bookings"} from today on, any date`} tone="accent" />
      </div>

      <Card padded={false} className="mt-4 overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500">No payments match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Paid</th>
                  {!venueId && <th className="px-4 py-2.5">Venue</th>}
                  <th className="px-4 py-2.5">Booking</th>
                  <th className="px-4 py-2.5">Guest</th>
                  <th className="px-4 py-2.5">Booking date</th>
                  <th className="px-4 py-2.5">What for</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Refunded</th>
                  <th className="px-4 py-2.5 text-right">Net</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {shown.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-zinc-700">
                      {r.paidAt ? when(r.paidAt, r.timezone) : <span className="text-zinc-400">Sent {when(r.requestedAt, r.timezone)}</span>}
                    </td>
                    {!venueId && <td className="whitespace-nowrap px-4 py-2.5 text-zinc-700">{r.venueName}</td>}
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {r.bookingId ? (
                        <Link href={`/staff/${r.venueSlug}/bookings/${r.bookingId}`} className="font-medium text-[var(--accent)] hover:underline">
                          {r.bookingRef ?? "Open"}
                        </Link>
                      ) : (
                        <span className="text-zinc-400">Booking removed</span>
                      )}
                    </td>
                    <td className="max-w-[14rem] truncate px-4 py-2.5 text-zinc-900">{r.guest ?? ""}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-zinc-700">{shortDate(r.bookingDate.toISOString().slice(0, 10))}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-zinc-700">{r.whatFor}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-zinc-900">{pounds(r.amountPence)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-zinc-500">{r.refundedPence ? pounds(r.refundedPence) : ""}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums text-zinc-900">{r.netPence ? pounds(r.netPence) : ""}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {rows.length > shown.length && (
        <p className="mt-3 text-sm text-zinc-500">
          Showing the latest {shown.length} of {rows.length}. The totals and the CSV include them all.
        </p>
      )}
    </div>
  );
}
