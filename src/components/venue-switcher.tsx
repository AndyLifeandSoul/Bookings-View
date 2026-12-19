"use client";

import { Building2, ChevronsUpDown } from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import type { VenueOption } from "@/lib/venues/list-active-venues";

/**
 * Jumps to the same section under a different venue, staying in whichever
 * app (staff or admin) it was used from - this is rendered both in the
 * admin layout and on the staff dashboard, for the OWNER/MANAGER sessions
 * that can see every venue, and switching venue must not silently jump a
 * staff-diary session into the admin pages (or vice versa). Root
 * ("staff"/"admin") and section come straight from the current path, so
 * this needs no per-page configuration to know which one it's in.
 *
 * Deliberately doesn't try to preserve a deeper path like an edit page's
 * id - /admin/dv8/booking-types/abc123 or /staff/dv8/bookings/abc123
 * switched to another venue would 404 on an id that belongs to dv8, not the
 * new venue - so a venue switch always lands on that section's list page.
 */
export function VenueSwitcher({
  venues,
  currentSlug,
  variant = "light",
  attention,
}: {
  venues: VenueOption[];
  currentSlug: string;
  /** Unread messages plus open enquiries per venue id (audit S8), so other venues' new items show here. */
  attention?: Record<string, number>;
  /** "dark" for use inside TopBar (staff app's dark top nav); "light" (default) for the venue-settings sub-nav, which sits on the page's white/zinc-50 background. */
  variant?: "light" | "dark";
}) {
  const router = useRouter();
  const pathname = usePathname();

  if (venues.length <= 1) return null;

  const others = venues.filter((v) => v.slug !== currentSlug && (attention?.[v.id] ?? 0) > 0);
  const othersTotal = others.reduce((sum, v) => sum + (attention?.[v.id] ?? 0), 0);

  function handleChange(nextSlug: string) {
    if (nextSlug === currentSlug) return;
    // The Settings home picks its venue with ?venue=.
    if (pathname === "/admin/settings") {
      router.push(`/admin/settings?venue=${nextSlug}`);
      return;
    }
    const segments = pathname.split("/"); // ["", root, venueSlug, section?, ...]
    const root = segments[1] || "admin";
    const section = segments[3];
    router.push(section ? `/${root}/${nextSlug}/${section}` : `/${root}/${nextSlug}`);
  }

  return (
    <div className="relative flex items-center gap-2">
      <div className="relative">
      <Building2
        className={`pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
          variant === "dark" ? "text-zinc-400" : "text-zinc-400"
        }`}
        strokeWidth={2.25}
        aria-hidden
      />
      <select
        value={currentSlug}
        onChange={(e) => handleChange(e.target.value)}
        aria-label="Switch venue"
        // appearance-none: Safari draws its own native select and ignores the
        // left padding, which put the building icon on top of the venue
        // name. Drawing the arrow ourselves keeps the padding in every browser.
        className={
          variant === "dark"
            ? "cursor-pointer appearance-none rounded-md border border-zinc-700 bg-zinc-800 py-1 pl-7 pr-7 text-sm font-medium text-zinc-100 transition-colors hover:border-zinc-600 hover:bg-zinc-700"
            : "cursor-pointer appearance-none rounded-md border border-zinc-300 bg-white py-1 pl-7 pr-7 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:border-zinc-400"
        }
      >
        {venues.map((v) => (
          <option key={v.slug} value={v.slug}>
            {v.name}
            {(attention?.[v.id] ?? 0) > 0 ? ` (${attention?.[v.id]} new)` : ""}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" strokeWidth={2.25} aria-hidden />
      </div>
      {othersTotal > 0 && (
        <button
          type="button"
          onClick={() => handleChange(others[0]!.slug)}
          title={others.map((v) => `${v.name}: ${attention?.[v.id]} new`).join(", ")}
          className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950 hover:bg-amber-300"
        >
          {others.length === 1 ? `${others[0]!.name}: ${othersTotal} new` : `${othersTotal} new elsewhere`}
        </button>
      )}
    </div>
  );
}
