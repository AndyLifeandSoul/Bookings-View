"use client";

import { Clock } from "lucide-react";

/**
 * One dropdown of times, every 15 minutes from 06:00 through to 05:45 the
 * next morning, for booking arrival and leaving times. One click and a
 * scroll instead of separate hour and minute boxes. Times after midnight
 * are stored as 24:30, 25:00 and so on (they belong to the evening the
 * booking started) and shown as 00:30, 01:00 under "After midnight".
 * A saved time off the 15-minute grid (19:10) is kept in the list.
 */
const pad = (n: number) => String(n).padStart(2, "0");
const label = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return `${pad(h % 24)}:${pad(m)}`;
};

export function TimeSlotSelect({
  value,
  onChange,
  label: ariaLabel,
  hint,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
  /** Small text on the right of the box, e.g. "2h". */
  hint?: string;
}) {
  const day: string[] = [];
  const night: string[] = [];
  for (let mins = 6 * 60; mins < 30 * 60; mins += 15) {
    const v = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
    (mins >= 24 * 60 ? night : day).push(v);
  }
  // Normalise a stored early-hours time (00:30) to that night's 24:30.
  const [h = 0, m = 0] = value.split(":").map(Number);
  const current = value ? `${pad(h < 6 ? h + 24 : h)}:${pad(m)}` : "";
  if (current && !day.includes(current) && !night.includes(current)) {
    (h < 6 || h >= 24 ? night : day).push(current);
    day.sort();
    night.sort();
  }

  return (
    <span className="relative inline-flex w-full">
      <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--accent)]" strokeWidth={2} />
      <select
        aria-label={ariaLabel}
        value={current}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full appearance-none rounded-lg border border-zinc-300 bg-white pl-9 pr-12 text-sm font-medium tabular-nums text-zinc-900 shadow-sm outline-none transition-colors hover:border-zinc-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
      >
        {!current && <option value="">Choose</option>}
        {day.map((v) => (
          <option key={v} value={v}>
            {label(v)}
          </option>
        ))}
        <optgroup label="After midnight">
          {night.map((v) => (
            <option key={v} value={v}>
              {label(v)}
            </option>
          ))}
        </optgroup>
      </select>
      {hint && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-zinc-400">{hint}</span>}
    </span>
  );
}
