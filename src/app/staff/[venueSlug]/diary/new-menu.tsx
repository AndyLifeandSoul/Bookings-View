"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Plus, ChevronDown, CalendarPlus, UserPlus, MessageCirclePlus } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { AddWalkInButton } from "./add-walk-in-button";

type WalkInProps = Omit<React.ComponentProps<typeof AddWalkInButton>, "renderTrigger">;

/** The diary's one "New" button: a booking, a walk-in or an enquiry. Walk-ins are for table businesses only. */
export function DiaryNewMenu({ walkIn, walkIns = true }: { walkIn: WalkInProps; walkIns?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const openWalkIn = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const item = "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50";
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={buttonStyles("primary", "sm")}>
        <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
        New
        <ChevronDown className="h-3.5 w-3.5" strokeWidth={2.25} />
      </button>
      <div
        role="menu"
        className={`absolute right-0 z-30 mt-1.5 w-52 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 [box-shadow:var(--shadow-lg)] ${open ? "" : "hidden"}`}
      >
        <Link role="menuitem" href={`/staff/${walkIn.venueSlug}/bookings/new?date=${walkIn.dateStr}`} className={item}>
          <CalendarPlus className="h-4 w-4 text-zinc-400" strokeWidth={2} />
          Booking
        </Link>
        {walkIns && (
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              openWalkIn.current?.();
            }}
          >
            <UserPlus className="h-4 w-4 text-zinc-400" strokeWidth={2} />
            Walk-in
          </button>
        )}
        <Link role="menuitem" href={`/staff/${walkIn.venueSlug}/enquiries/new?date=${walkIn.dateStr}`} className={item}>
          <MessageCirclePlus className="h-4 w-4 text-zinc-400" strokeWidth={2} />
          Enquiry
        </Link>
      </div>
      {/* Outside the menu, so its form stays open after the menu closes. */}
      {walkIns && (
        <AddWalkInButton
          {...walkIn}
          renderTrigger={(o) => {
            openWalkIn.current = o;
            return null;
          }}
        />
      )}
    </div>
  );
}
