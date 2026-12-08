"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * A month calendar: pick a day in one click, arrows to change month,
 * "Today" to jump back. Weeks start on Monday. Works with "YYYY-MM-DD"
 * strings throughout, so there is no time zone to get wrong. Arrow keys
 * move around the days, Enter picks, Page Up and Page Down change month.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parse(s: string | null | undefined): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  return match ? { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) } : null;
}
function addDays(s: string, n: number): string {
  const p = parse(s)!;
  const dt = new Date(Date.UTC(p.y, p.m, p.d + n));
  return iso(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}
export function todayIso(): string {
  const t = new Date();
  return iso(t.getFullYear(), t.getMonth(), t.getDate());
}

export function Calendar({
  value,
  onPick,
  min,
}: {
  value: string | null;
  onPick: (date: string) => void;
  /** Days before this ("YYYY-MM-DD") can't be picked. */
  min?: string;
}) {
  const today = todayIso();
  const start = parse(value) ?? parse(today)!;
  const [view, setView] = useState({ y: start.y, m: start.m });
  const [focus, setFocus] = useState(value ?? today);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, view]);

  function shiftMonth(n: number) {
    setView((v) => {
      const dt = new Date(Date.UTC(v.y, v.m + n, 1));
      return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() };
    });
  }

  function moveFocus(next: string) {
    moved.current = true;
    const p = parse(next)!;
    setFocus(next);
    setView({ y: p.y, m: p.m });
  }

  const first = new Date(Date.UTC(view.y, view.m, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(Date.UTC(view.y, view.m, 1 - lead + i));
    days.push(iso(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  }

  return (
    <div className="w-[17.5rem] select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month" className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
          <ChevronLeft className="h-4 w-4" strokeWidth={2.25} />
        </button>
        <span className="text-sm font-semibold text-zinc-900" aria-live="polite">
          {MONTHS[view.m]} {view.y}
        </span>
        <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month" className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
          <ChevronRight className="h-4 w-4" strokeWidth={2.25} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div
        ref={grid}
        role="grid"
        className="grid grid-cols-7 gap-0.5"
        onKeyDown={(e) => {
          const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          if (e.key in step) {
            e.preventDefault();
            moveFocus(addDays(focus, step[e.key]));
          } else if (e.key === "PageUp" || e.key === "PageDown") {
            e.preventDefault();
            const p = parse(focus)!;
            const dt = new Date(Date.UTC(p.y, p.m + (e.key === "PageUp" ? -1 : 1), 1));
            const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
            moveFocus(iso(dt.getUTCFullYear(), dt.getUTCMonth(), Math.min(p.d, last)));
          }
        }}
      >
        {days.map((d) => {
          const p = parse(d)!;
          const inMonth = p.m === view.m;
          const selected = d === value;
          const isToday = d === today;
          const disabled = !!min && d < min;
          return (
            <button
              key={d}
              type="button"
              data-day={d}
              tabIndex={d === focus ? 0 : -1}
              disabled={disabled}
              aria-pressed={selected}
              aria-label={new Date(Date.UTC(p.y, p.m, p.d)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
              onClick={() => onPick(d)}
              className={`flex h-9 items-center justify-center rounded-lg text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:text-zinc-300 ${
                selected
                  ? "bg-[var(--accent)] font-semibold text-white shadow-sm"
                  : isToday
                    ? "font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--accent)]/40 hover:bg-[var(--accent-soft)]"
                    : inMonth
                      ? "text-zinc-800 hover:bg-[var(--accent-soft)]"
                      : "text-zinc-300 hover:bg-zinc-50"
              }`}
            >
              {p.d}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2">
        <button
          type="button"
          onClick={() => onPick(today)}
          disabled={!!min && today < min}
          className="rounded-md px-2 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-40"
        >
          Today
        </button>
        <button type="button" onClick={() => onPick(addDays(today, 1))} className="rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100">
          Tomorrow
        </button>
      </div>
    </div>
  );
}

/** "Fri 11 Dec 2026" for a "YYYY-MM-DD" string. */
export function shortDateLabel(s: string): string {
  const p = parse(s);
  if (!p) return s;
  return new Date(Date.UTC(p.y, p.m, p.d)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
