"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StickyNote } from "lucide-react";

const WIDTH = 256;

/**
 * The note icon on a diary bookings-list row, showing the start of the
 * booking note on hover. The bubble is drawn in a portal with fixed
 * positioning, so the scrolling bookings list can't cut it off, and it is
 * kept inside the window. Kept short on purpose: the full note is on the
 * booking.
 */
export function NoteTip({ note }: { note: string }) {
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const id = useId();

  function show() {
    const r = icon.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
    const above = r.bottom + 150 > window.innerHeight && r.top > 150;
    setPos({ top: above ? r.top - 6 : r.bottom + 6, left, above });
  }

  useEffect(() => {
    if (!pos) return;
    const hide = () => setPos(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [pos]);

  return (
    <span
      ref={icon}
      className="flex items-center"
      onMouseEnter={show}
      onMouseLeave={() => setPos(null)}
      aria-describedby={pos ? id : undefined}
    >
      <StickyNote className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.25} aria-label="Booking note">
        <title>Booking note</title>
      </StickyNote>
      {pos &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{ top: pos.top, left: pos.left, width: Math.min(WIDTH, window.innerWidth - 16) }}
            className={`pointer-events-none fixed z-[200] rounded-md border border-zinc-200 bg-white p-2 text-left text-xs font-normal text-zinc-700 normal-case [box-shadow:var(--shadow-md)] ${pos.above ? "-translate-y-full" : ""}`}
          >
            <span className="line-clamp-5 whitespace-pre-line break-words">{note}</span>
            {note.length > 220 && <span className="mt-1 block font-medium text-zinc-500">Open the booking for the full note.</span>}
          </span>,
          document.body,
        )}
    </span>
  );
}
