"use server";

import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { getCustomerAppUrl } from "@/lib/pre-order/links";
import { prisma } from "@/lib/db/client";
import { clock } from "@/lib/time/clock";

export type GuestPreview = { error: string } | { times: { time: string; lengths: string }[] };

function lengthLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

/**
 * Exactly what a guest is offered for this booking type on a date (audit
 * S7): asks the guest site's own availability API, so every rule applies
 * (opening hours, special dates, date exceptions, stop taking bookings,
 * tables already booked) rather than a second copy of the rules here.
 */
export async function previewGuestTimes(venueId: string, bookingTypeId: string, date: string, partySize: number): Promise<GuestPreview> {
  await requireAdminSession();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick a date." };
  const size = Math.trunc(Number(partySize));
  if (!(size >= 1 && size <= 500)) return { error: "Pick a group size." };
  const type = await prisma.bookingType.findFirst({ where: { id: bookingTypeId, venueId }, select: { slug: true, active: true, venue: { select: { slug: true } } } });
  if (!type) return { error: "Booking type not found." };
  if (!type.active) return { error: "This booking type is switched off, so guests can't see it at all." };

  const url = `${getCustomerAppUrl()}/api/venues/${encodeURIComponent(type.venue.slug)}/availability?bookingType=${encodeURIComponent(type.slug)}&date=${date}&partySize=${size}`;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const body = (await res.json().catch(() => ({}))) as { slots?: { startMinutes: number; availableDurationsMinutes: number[] }[]; error?: string };
    if (!res.ok) return { error: body.error ?? `The booking site answered ${res.status}.` };
    return {
      times: (body.slots ?? []).map((s) => ({
        time: clock(`${String(Math.floor(s.startMinutes / 60)).padStart(2, "0")}:${String(s.startMinutes % 60).padStart(2, "0")}`),
        lengths: s.availableDurationsMinutes.map(lengthLabel).join(", "),
      })),
    };
  } catch {
    return { error: "Couldn't reach the booking site. Try again in a moment." };
  }
}
