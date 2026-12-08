"use client";

import { TimeBox } from "@/components/time-box";

/** Booking arrival and leaving times on Add booking: a full-width night TimeBox. */
export function TimeSlotSelect({ value, onChange, label, hint }: { value: string; onChange: (next: string) => void; label: string; hint?: string }) {
  return <TimeBox night value={value} onChange={onChange} label={label} hint={hint} className="w-full" />;
}
