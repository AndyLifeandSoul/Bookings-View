"use client";

import { InfoTip } from "@/components/ui/info-tip";

import { useState } from "react";
import { TimeFieldSelect } from "@/components/time-field-select";
import { DateFieldSelect } from "@/components/date-field-select";

export type OverrideKind = "closed" | "hours" | "private" | "block";
type Kind = OverrideKind;

/** An existing special date's values, to fill the fields when changing it. */
export interface OverrideInitial {
  kind: OverrideKind;
  dateFrom: string;
  dateTo: string;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
}

const KINDS: { value: Kind; title: string; tip?: string }[] = [
  { value: "closed", title: "Closed" },
  { value: "hours", title: "Different hours" },
  { value: "private", title: "Private hire only", tip: "Only private hire booking types can book, at these times." },
  { value: "block", title: "No arrivals for part of the day", tip: "Stops guests booking to arrive between the two times. Bookings that start earlier can still run through it." },
];

/**
 * The fields for one special date or range, asked as a single plain choice
 * and turned into the canBook/mode/times the addOverride and
 * updateOverride actions read. Pass `initial` to change an existing one.
 */
export function OverrideFields({ initial }: { initial?: OverrideInitial } = {}) {
  const [kind, setKind] = useState<Kind>(initial?.kind ?? "closed");
  const needsTimes = kind !== "closed";

  return (
    <div className="flex flex-col gap-5">
      <input type="hidden" name="canBook" value={kind === "hours" || kind === "private" ? "on" : "off"} />
      <input type="hidden" name="mode" value={kind === "private" ? "PRIVATE_HIRE_ONLY" : "OPEN"} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-800">From</span>
          <DateFieldSelect name="dateFrom" defaultValue={initial?.dateFrom} label="From" />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-800">
            Until
            <InfoTip>Leave blank for a single day.</InfoTip>
          </span>
          <DateFieldSelect name="dateTo" defaultValue={initial && initial.dateTo !== initial.dateFrom ? initial.dateTo : undefined} label="Until" placeholder="Same day" clearable />
        </div>
      </div>

      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium text-zinc-800">What happens</legend>
        {KINDS.map((k) => (
          <label
            key={k.value}
            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 ${kind === k.value ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-zinc-200 bg-white hover:border-zinc-300"}`}
          >
            <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="mt-0.5 h-4 w-4" />
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-zinc-900">
                {k.title}
                {k.tip && <InfoTip>{k.tip}</InfoTip>}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {needsTimes && (
        <div className="flex flex-wrap gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-800">{kind === "block" ? "No arrivals from" : "Opens"}</span>
            <TimeFieldSelect name="startTime" optional defaultValue={initial?.startTime ?? undefined} label={kind === "block" ? "No arrivals from" : "Opens"} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-800">{kind === "block" ? "Until" : "Closes"}</span>
            <TimeFieldSelect name="endTime" optional defaultValue={initial?.endTime ?? undefined} label={kind === "block" ? "Until" : "Closes"} />
          </div>
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-800">Note for staff</span>
        <input type="text" name="note" defaultValue={initial?.note ?? ""} placeholder={kind === "block" ? "Kitchen catch-up" : kind === "closed" ? "Staff Christmas party" : "Boxing Day"} className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" />
      </label>
    </div>
  );
}
