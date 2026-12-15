"use client";

import { DatePicker } from "@/components/date-picker";
import { buttonStyles } from "@/components/ui/button";

/** Custom date range for the payments ledger; keeps the other filters as they are. */
export function RangeForm({ from, to, keep }: { from: string; to: string; keep: Record<string, string | undefined> }) {
  return (
    <form method="get" action="/admin/reports/payments" className="flex flex-wrap items-center gap-2">
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <input type="hidden" name="period" value="custom" />
      <DatePicker name="from" defaultValue={from} label="From" />
      <span className="text-sm text-zinc-500">to</span>
      <DatePicker name="to" defaultValue={to} label="To" />
      <button type="submit" className={buttonStyles("secondary", "sm")}>
        Show
      </button>
    </form>
  );
}
