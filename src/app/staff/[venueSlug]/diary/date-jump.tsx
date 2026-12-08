"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar } from "@/components/ui/calendar";
import { Popover } from "@/components/ui/popover";

/**
 * The diary's date label, made clickable. Prev/Next only move one day at
 * a time, so jumping weeks out meant repeated clicking. A click opens a
 * calendar; picking a day goes straight to that day's diary, and a click
 * anywhere else (or Escape) closes it. Our own calendar rather than the
 * browser's, which in Safari only went away on its own after a while.
 */
export function DateJump({ venueSlug, dateStr, label }: { venueSlug: string; dateStr: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <>
      {/* Fixed width and lining figures, so the label is the same size every day. */}
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}. Choose a date`}
        className={`inline-block w-[8.5rem] cursor-pointer whitespace-nowrap rounded-md text-center text-sm font-medium tabular-nums underline decoration-dotted underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)] ${
          open ? "text-[var(--accent)] decoration-[var(--accent)]" : "text-zinc-900 decoration-zinc-400"
        }`}
      >
        {label}
      </button>
      <Popover anchor={button} open={open} onClose={() => setOpen(false)} label="Go to a date" align="center">
        <Calendar
          value={dateStr}
          onPick={(next) => {
            setOpen(false);
            if (next !== dateStr) router.push(`/staff/${venueSlug}/diary?date=${next}`);
          }}
        />
      </Popover>
    </>
  );
}
