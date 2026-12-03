"use client";

import { useState } from "react";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
/**
 * A night's hours for booking times: 06 to 23, then 00 to 05 after
 * midnight, which submit as 24 to 29 so the booking stays on the evening it
 * belongs to (audit D2). The label is always the clock hour.
 */
const NIGHT_HOURS = [...Array.from({ length: 18 }, (_, i) => i + 6), ...Array.from({ length: 6 }, (_, i) => i + 24)].map((h) => ({
  value: String(h).padStart(2, "0"),
  label: String(h % 24).padStart(2, "0") + (h >= 24 ? " (after midnight)" : ""),
}));

/**
 * Hour and minute dropdowns that submit one "HH:mm" value under `name` via a
 * hidden input, or "" when no hour is picked (meaning "not set").
 *
 * Replaces native <input type="time"> in the booking type form. Safari drops
 * typed values from the native picker: type "18", tab away, and the field is
 * left half-filled, so the browser rejects it as invalid on submit even though
 * it looks complete. Dropdowns have no half-typed state. This is the same fix
 * TimeFieldSelect applies on the opening hours page, but it keeps the single
 * "HH:mm" field the booking type server actions already read, so those actions
 * are unchanged.
 *
 * Controlled (`value` + `onChange`, for rows held in parent state) or
 * uncontrolled (`defaultValue`). `disabled` greys it out and stops it
 * submitting, the same as a disabled input.
 */
export function TimeSelect({
  name,
  value,
  defaultValue,
  onChange,
  disabled = false,
  label,
  minuteStep = 5,
  night = false,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (next: string) => void;
  disabled?: boolean;
  /** Read out to screen readers, e.g. "Saturday first arrival". */
  label: string;
  minuteStep?: number;
  /** Booking times: hours after midnight belong to the same night (see NIGHT_HOURS). */
  night?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [rawHour = "", rawMinute = "00"] = current ? current.split(":") : [];
  let hour = rawHour ? rawHour.padStart(2, "0") : "";
  // An early-hours value saved the old way (00:30) is shown as that night's 00:30.
  if (night && hour && Number(hour) < 6) hour = String(Number(hour) + 24);
  const minute = rawMinute.padStart(2, "0");

  const minutes: string[] = [];
  for (let m = 0; m < 60; m += minuteStep) minutes.push(String(m).padStart(2, "0"));
  // Keep an existing odd minute (say :07) selectable rather than silently changing it.
  if (!minutes.includes(minute)) minutes.push(minute);
  minutes.sort();

  function set(next: string) {
    if (value === undefined) setInner(next);
    onChange?.(next);
  }

  const composed = hour ? `${hour}:${minute}` : "";
  const selectClass =
    "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400";

  return (
    <span className="inline-flex items-center gap-1">
      <select
        aria-label={`${label}, hour`}
        value={hour}
        disabled={disabled}
        onChange={(e) => set(e.target.value ? `${e.target.value}:${minute}` : "")}
        className={selectClass}
      >
        <option value="">--</option>
        {night
          ? NIGHT_HOURS.map((h) => (
              <option key={h.value} value={h.value}>
                {h.label}
              </option>
            ))
          : HOURS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
      </select>
      <span className="text-zinc-400" aria-hidden="true">
        :
      </span>
      <select
        aria-label={`${label}, minutes`}
        value={minute}
        disabled={disabled || !hour}
        onChange={(e) => set(hour ? `${hour}:${e.target.value}` : "")}
        className={selectClass}
      >
        {minutes.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      {name && <input type="hidden" name={name} value={composed} disabled={disabled} />}
    </span>
  );
}
