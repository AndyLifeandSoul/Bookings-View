"use client";

import { useRouter } from "next/navigation";

/**
 * The diary's date label, made clickable. Prev/Next only move one day at
 * a time, so jumping several weeks out meant repeated clicking. This
 * overlays a native <input type="date"> on top of the visible formatted
 * label (same size, invisible), so a click anywhere on the label opens the
 * browser's own calendar rather than needing a custom calendar widget.
 * Picking a date navigates straight to that day's diary.
 *
 * Desktop Chrome and Edge only open the calendar from the little calendar
 * icon at the input's right edge; a click on the date text just selects
 * the day/month/year part, which on an invisible input looks like nothing
 * happened. So a click calls showPicker() to open the calendar from
 * anywhere on the label. Browsers without showPicker keep their own
 * behaviour (Safari and phones open the picker on any tap anyway).
 */
export function DateJump({ venueSlug, dateStr, label }: { venueSlug: string; dateStr: string; label: string }) {
  const router = useRouter();

  return (
    <span className="relative inline-flex">
      {/* Fixed width and lining figures, so the label is the same size every day. */}
      <span className="inline-block w-[8.5rem] cursor-pointer whitespace-nowrap text-center text-sm font-medium tabular-nums text-zinc-900 underline decoration-dotted decoration-zinc-400 underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]">
        {label}
      </span>
      <input
        type="date"
        value={dateStr}
        onChange={(e) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
            router.push(`/staff/${venueSlug}/diary?date=${e.target.value}`);
          }
        }}
        onClick={(e) => {
          const input = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
          try {
            input.showPicker?.();
          } catch {
            // Not allowed here (old browser, or not a direct click): the browser's own behaviour still applies.
          }
        }}
        aria-label="Jump to a date"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}
