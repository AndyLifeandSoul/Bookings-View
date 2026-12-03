import { clock } from "@/lib/time/clock";

export interface UpcomingDate {
  dateFrom: Date;
  dateTo: Date;
  canBook: boolean;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
  source: "venue" | "type";
  allow?: boolean;
}

function range(from: Date, to: Date): string {
  const f = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return from.getTime() === to.getTime() ? f(from) : `${f(from)} to ${f(to)}`;
}

/**
 * Why this type is (or isn't) bookable on the dates coming up (audit S11):
 * the venue's special dates that open it, and its own date exceptions,
 * which win over special dates.
 */
export function SpecialDatesList({ items, openOnSpecialDates }: { items: UpcomingDate[]; openOnSpecialDates: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">Coming up</h3>
        <p className="text-sm text-zinc-500">
          {openOnSpecialDates
            ? "This type also opens on the venue's special dates, within the special hours and this type's own first and last booking."
            : "This type ignores the venue's special dates and only runs on its own days and date exceptions."}
        </p>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-zinc-500">No special dates or date exceptions in the next 90 days.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 text-sm">
          {items.map((d, i) => {
            const times = d.startTime && d.endTime ? `${clock(d.startTime)} to ${clock(d.endTime)}` : null;
            let effect: string;
            if (d.source === "type") effect = d.allow ? `Open${times ? `, first booking ${clock(d.startTime!)}, last ${clock(d.endTime!)}` : ""} (this type's exception)` : "Closed for this type (this type's exception)";
            else if (!d.canBook) effect = "Venue closed";
            else effect = openOnSpecialDates ? `Opens this type${times ? ` (venue ${times})` : ""}` : `Special hours${times ? ` ${times}` : ""}, this type stays on its usual days`;
            return (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                <span className="font-medium text-zinc-800">{range(d.dateFrom, d.dateTo)}</span>
                <span className="text-zinc-600">
                  {effect}
                  {d.note ? <span className="text-zinc-400"> · {d.note}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
