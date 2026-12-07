"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * The diary's date label, made clickable. Prev/Next only move one day at
 * a time, so jumping several weeks out meant repeated clicking. Clicking
 * the label opens the browser's own calendar, and picking a date goes
 * straight to that day's diary.
 *
 * The label is a real button, and the date input sits underneath it (same
 * place, invisible, not clickable) only so the calendar opens in the right
 * spot. The button calls showPicker(), which Chrome, Edge, Firefox and
 * Safari all support. An invisible input clicked directly is not enough:
 * desktop Chrome, Edge and Firefox only open the calendar from the input's
 * own calendar icon, so a click on the date text did nothing you could see.
 * Older browsers without showPicker get the input focused instead, where
 * the arrow keys change the date.
 */
export function DateJump({ venueSlug, dateStr, label }: { venueSlug: string; dateStr: string; label: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  function open() {
    const el = input.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    try {
      if (el.showPicker) {
        el.showPicker();
        return;
      }
    } catch {
      // Refused (not a direct click, or an old browser): fall back to focusing it.
    }
    el.focus();
  }

  return (
    <span className="relative inline-flex">
      <input
        ref={input}
        type="date"
        value={dateStr}
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
            router.push(`/staff/${venueSlug}/diary?date=${e.target.value}`);
          }
        }}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
      {/* Fixed width and lining figures, so the label is the same size every day. */}
      <button
        type="button"
        onClick={open}
        aria-label={`${label}. Choose a date`}
        className="relative inline-block w-[8.5rem] cursor-pointer whitespace-nowrap rounded-md text-center text-sm font-medium tabular-nums text-zinc-900 underline decoration-dotted decoration-zinc-400 underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]"
      >
        {label}
      </button>
    </span>
  );
}
