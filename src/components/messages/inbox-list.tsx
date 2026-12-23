import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { Card } from "@/components/ui/card";
import { INBOX_DAYS, type InboxRow } from "@/lib/staff/inbox";
import { clock } from "@/lib/time/clock";

function when(d: Date, timeZone: string): string {
  const now = new Date();
  const sameDay = d.toLocaleDateString("en-GB", { timeZone }) === now.toLocaleDateString("en-GB", { timeZone });
  return sameDay
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone });
}

/** The Messages inbox: unread first (bold, with a dot), then everything else from the last few weeks. */
export function InboxList({ rows, showVenue, timeZone = "Europe/London" }: { rows: InboxRow[]; showVenue: boolean; timeZone?: string }) {
  if (rows.length === 0) {
    return (
      <Card className="mt-6 flex flex-col items-center gap-2 py-10 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
          <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <p className="text-sm text-zinc-500">No guest messages in the last {INBOX_DAYS} days.</p>
      </Card>
    );
  }
  const unread = rows.filter((r) => r.unread > 0).length;
  return (
    <>
      <p className="mt-1 text-sm text-zinc-500">
        {unread > 0 ? `${unread} unread. ` : "Nothing unread. "}
        Guest replies from the last {INBOX_DAYS} days: unread at the top, then newest first. Opening one marks it read; you can mark it unread again on the booking.
      </p>
      <Card padded={false} className="mt-6 overflow-hidden">
        <ul className="divide-y divide-zinc-100">
          {rows.map((r) => {
            const isUnread = r.unread > 0;
            return (
              <li key={r.bookingId}>
                <Link
                  href={`/staff/${r.venueSlug}/bookings/${r.bookingId}`}
                  className={`flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-zinc-50 ${isUnread ? "bg-[var(--accent-soft)]/40" : ""}`}
                >
                  <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${isUnread ? "bg-[var(--accent)]" : "bg-transparent"}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={`text-sm ${isUnread ? "font-semibold text-zinc-900" : "font-medium text-zinc-700"}`}>{r.customerName}</span>
                      {isUnread && (
                        <span className="rounded-full bg-[var(--info-soft)] px-2 py-0.5 text-xs font-medium text-[var(--info-soft-text)]">
                          {r.unread} unread
                        </span>
                      )}
                      {!isUnread && r.replied && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-500">Replied</span>}
                      {r.isEnquiry && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">Enquiry</span>}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      {showVenue ? `${r.venueName} · ` : ""}
                      {r.typeName} · {r.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}, {clock(r.startTime)}
                    </span>
                    <span className={`mt-1.5 block truncate text-sm ${isUnread ? "text-zinc-800" : "text-zinc-500"}`}>{r.lastGuestText}</span>
                  </span>
                  <span className={`shrink-0 text-xs tabular-nums ${isUnread ? "font-semibold text-zinc-700" : "text-zinc-400"}`}>{when(r.lastGuestAt, timeZone)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
