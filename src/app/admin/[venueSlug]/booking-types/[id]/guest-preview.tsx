"use client";

import { useState, useTransition } from "react";
import { DateSelect } from "@/components/date-select";
import { buttonStyles } from "@/components/ui/button";
import { previewGuestTimes, type GuestPreview as Result } from "./preview-actions";

/** "What guests see on this date" (audit S7). */
export function GuestPreview({ venueId, bookingTypeId, today }: { venueId: string; bookingTypeId: string; today: string }) {
  const [date, setDate] = useState(today);
  const [size, setSize] = useState("2");
  const [result, setResult] = useState<Result | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">What guests see</h3>
        <p className="text-sm text-zinc-500">The times the booking page offers for a date, with every setting, special date and existing booking taken into account. Save changes first.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Date</span>
          <DateSelect name="previewDate" defaultValue={today} onChange={setDate} label="Preview date" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Guests</span>
          <input type="number" min={1} max={500} value={size} onChange={(e) => setSize(e.target.value)} className="w-20 rounded-md border border-zinc-300 px-2 py-1.5" />
        </label>
        <button
          type="button"
          disabled={pending}
          className={buttonStyles("secondary", "sm")}
          onClick={() => startTransition(async () => setResult(await previewGuestTimes(venueId, bookingTypeId, date, Number(size))))}
        >
          {pending ? "Checking…" : "Show times"}
        </button>
      </div>
      {result && "error" in result && <p className="text-sm text-[var(--danger-soft-text)]">{result.error}</p>}
      {result && "times" in result && (
        result.times.length === 0 ? (
          <p className="text-sm text-zinc-600">No times offered: guests see this date as unavailable for {size}. Check opening hours, special dates, date exceptions, stop taking bookings and minimum notice.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {result.times.map((t) => (
              <span key={t.time} title={`Can stay ${t.lengths}`} className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-sm tabular-nums text-zinc-800">
                {t.time}
              </span>
            ))}
          </div>
        )
      )}
    </div>
  );
}
