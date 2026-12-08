"use client";

import { useRef, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { Calendar, shortDateLabel } from "@/components/ui/calendar";
import { Popover } from "@/components/ui/popover";

/**
 * A date field that opens a calendar: one click to open, one to pick.
 * Replaces the old day, month and year dropdowns (three or more clicks for
 * every date). Still not the browser's own date input, for the reason the
 * old dropdowns existed: Safari's can show a date that isn't really in the
 * field. This always submits exactly what it shows.
 *
 * Submits "YYYY-MM-DD" under `name` (or "" when empty), or, with
 * `partsName`, as `${partsName}-day`, `-month` and `-year` for the actions
 * that read the date in parts.
 */
export function DatePicker({
  name,
  partsName,
  value,
  defaultValue,
  onChange,
  label,
  placeholder = "Choose a date",
  clearable = false,
  min,
  className = "",
}: {
  name?: string;
  partsName?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (next: string) => void;
  /** Read out to screen readers, e.g. "Booking date". */
  label: string;
  placeholder?: string;
  /** Shows a small x to empty the field (for optional dates). */
  clearable?: boolean;
  min?: string;
  className?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  function set(next: string) {
    if (value === undefined) setInner(next);
    onChange?.(next);
  }

  const [y = "", m = "", d = ""] = current ? current.split("-") : [];

  return (
    <span className={`relative inline-flex w-fit self-start ${className}`}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={current ? `${label}: ${shortDateLabel(current)}. Change` : `${label}: ${placeholder}`}
        className={`inline-flex h-10 min-w-[11.5rem] items-center gap-2 rounded-lg border bg-white pl-3 text-left text-sm shadow-sm transition-colors hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
          open ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/15" : "border-zinc-300"
        } ${clearable && current ? "pr-8" : "pr-3"}`}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
        <span className={`tabular-nums ${current ? "font-medium text-zinc-900" : "text-zinc-400"}`}>{current ? shortDateLabel(current) : placeholder}</span>
      </button>
      {clearable && current && (
        <button
          type="button"
          onClick={() => set("")}
          aria-label={`Clear ${label.toLowerCase()}`}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2.25} />
        </button>
      )}
      <Popover anchor={button} open={open} onClose={() => setOpen(false)} label={label}>
        <Calendar
          value={current || null}
          min={min}
          onPick={(next) => {
            set(next);
            setOpen(false);
            button.current?.focus();
          }}
        />
      </Popover>
      {name && <input type="hidden" name={name} value={current} />}
      {partsName && (
        <>
          <input type="hidden" name={`${partsName}-day`} value={d} />
          <input type="hidden" name={`${partsName}-month`} value={m} />
          <input type="hidden" name={`${partsName}-year`} value={y} />
        </>
      )}
    </span>
  );
}
