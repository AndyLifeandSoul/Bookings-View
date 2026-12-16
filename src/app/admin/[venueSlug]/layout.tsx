import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { VenueSwitcher } from "@/components/venue-switcher";
import { PillNav } from "@/components/pill-nav";
import { activeVenuesFor } from "@/lib/staff/venue-access";

export const dynamic = "force-dynamic";

export default async function AdminVenueLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await params;
  const { venue, session } = await requireAdminVenue(venueSlug);
  const venues = await activeVenuesFor(session);

  // Staff Accounts deliberately isn't here, it's not a per-venue concept
  // (see /admin/staff/page.tsx's doc comment), so it's a standalone
  // top-level tab in the outer admin/layout.tsx instead of living in this
  // venue-scoped sub-nav.
  const nav: React.ComponentProps<typeof PillNav>["items"] = [
    { href: `/admin/${venue.slug}/go-live`, label: "Go Live", icon: "checklist" },
    { href: `/admin/${venue.slug}/details`, label: "Venue Details", icon: "store" },
    { href: `/admin/${venue.slug}/hours`, label: "Opening Hours", icon: "clock" },
    { href: `/admin/${venue.slug}/booking-types`, label: "Booking Types", icon: "tag" },
    { href: `/admin/${venue.slug}/tables`, label: "Tables & Areas", icon: "grid" },
    { href: `/admin/${venue.slug}/floor-plan`, label: "Floor Plan", icon: "plan" },
    { href: `/admin/${venue.slug}/menus`, label: "Pre-order Menus", icon: "menu" },
    { href: `/admin/${venue.slug}/extras`, label: "Extras", icon: "gift" },
    { href: `/admin/${venue.slug}/offers`, label: "Offer Codes", icon: "offer" },
    { href: `/admin/${venue.slug}/emails`, label: "Guest Emails", icon: "mail" },
    { href: `/admin/${venue.slug}/marketing`, label: "Marketing", icon: "megaphone" },
    { href: `/admin/${venue.slug}/import`, label: "Import Bookings", icon: "upload" },
  ];

  return (
    <>
      <div className="border-b border-zinc-200 bg-white/80 px-4 py-4 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Link href="/admin/settings" className="text-sm text-zinc-400 transition-colors hover:text-zinc-700">
              Settings
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-zinc-300" strokeWidth={2.5} />
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900">{venue.name}</h1>
          </div>
          <VenueSwitcher venues={venues} currentSlug={venue.slug} />
        </div>
        <div className="mx-auto mt-4 max-w-6xl">
          <PillNav items={nav} />
        </div>
      </div>
      <div className="flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <div className="animate-in mx-auto max-w-6xl">{children}</div>
      </div>
    </>
  );
}
