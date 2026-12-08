"use client";

import { Clock } from "lucide-react";

/**
 * The one time field used everywhere: a single tidy box with a clock icon
 * and a list of times every 15 minutes, matching the date fields. One
 * click and a scroll instead of separate hour and minute boxes.
 *
 * `night` is for booking times: the list runs 06:00 to 05:45, and times
 * after midnight are stored as 24:30, 25:00 and so on (they belong to the
 * evening that started them) and listed under "After midnight". Otherwise
 * it's a plain 00:00 to 23:45 day. A saved time off the 15-minute grid
 * (19:10, say) stays in the list rather than being changed.
 */
const pad = (n: number) => String(n).padStart(2, "0");
const shown = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return `${pad(h % 24)}:${pad(m)}`;
};

export function TimeBox({
  value,
  onChange,
  label,
  disabled = false,
  optional = false,
  blankLabel = "--:--",
  night = false,
  hint,
  className = "",
}: {
  value: string;
  onChange: (next: string) => void;
  /** Read out to screen readers, e.g. "Arrival time". */
  label: string;
  disabled?: boolean;
  /** Adds a blank choice at the top (for times that can be left empty). */
  optional?: boolean;
  blankLabel?: string;
  night?: boolean;
  /** Small text on the right of the box, e.g. "2h". */
  hint?: string;
  className?: string;
}) {
  const day: string[] = [];
  const late: string[] = [];
  const from = night ? 6 * 60 : 0;
  for (let mins = from; mins < from + 24 * 60; mins += 15) {
    const v = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
    (mins >= 24 * 60 ? late : day).push(v);
  }
  let current = "";
  if (/^\d{1,2}:\d{2}$/.test(value)) {
    const [h, m] = value.split(":").map(Number);
    current = night ? `${pad(h < 6 ? h + 24 : h)}:${pad(m)}` : `${pad(h % 24)}:${pad(m)}`;
    if (!day.includes(current) && !late.includes(current)) {
      (night && (h < 6 || h >= 24) ? late : day).push(current);
      day.sort();
      late.sort();
    }
  }

  return (
    <span className={`relative inline-flex w-[8.5rem] shrink-0 ${className}`}>
      <Clock
        className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${disabled ? "text-zinc-300" : "text-[var(--accent)]"}`}
        strokeWidth={2}
      />
      <select
        aria-label={label}
        value={current}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-full appearance-none rounded-lg border border-zinc-300 bg-white pl-9 text-sm font-medium tabular-nums text-zinc-900 shadow-sm outline-none transition-colors hover:border-zinc-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-50 disabled:text-zinc-400 disabled:shadow-none ${hint ? "pr-12" : "pr-3"} ${current ? "" : "text-zinc-400"}`}
      >
        {(optional || !current) && <option value="">{optional ? blankLabel : "Choose"}</option>}
        {day.map((v) => (
          <option key={v} value={v}>
            {shown(v)}
          </option>
        ))}
        {late.length > 0 && (
          <optgroup label="After midnight">
            {late.map((v) => (
              <option key={v} value={v}>
                {shown(v)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {hint && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-zinc-400">{hint}</span>}
    </span>
  );
}
