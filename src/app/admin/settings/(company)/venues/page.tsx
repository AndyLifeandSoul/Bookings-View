import Link from "next/link";
import { Building2, ChevronRight, Plus } from "lucide-react";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { buttonStyles } from "@/components/ui/button";
import { prisma } from "@/lib/db/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { venueReadiness } from "@/lib/admin/readiness";
import { staffVenueIds } from "@/lib/staff/venue-access";
import { SettingsHeader } from "@/components/settings-ui";

export const dynamic = "force-dynamic";

/** Every venue, with whether it's taking bookings. Includes paused venues (greyed out), since an owner still needs to reach their settings. */
export default async function VenuesPage() {
  const session = await requireAdminSession();
  const scope = await staffVenueIds(session);
  const venues = await prisma.venue.findMany({
    where: { companyId: session.companyId, ...(scope ? { id: { in: scope } } : {}) },
    orderBy: { name: "asc" },
    select: { id: true, slug: true, name: true, active: true, address: true, logoImageType: true, logoUrl: true, updatedAt: true },
  });
  const readiness = new Map(
    await Promise.all(
      venues.map(async (v) => {
        const r = await venueReadiness(v.id);
        return [v.id, { live: r.live, left: r.items.filter((i) => i.required && !i.done).length }] as const;
      }),
    ),
  );

  return (
    <div>
      <SettingsHeader title="Venues" intro="Each venue has its own booking page, hours, tables and settings. Pick one to open its settings." help="venues">
        <Link href="/admin/settings/special-dates" className={buttonStyles("secondary", "sm")}>
          Special dates for several venues
        </Link>
        {session.role === "OWNER" && (
          <Link href="/admin/settings/new-venue" className={buttonStyles("primary", "sm")}>
            <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
            Add venue
          </Link>
        )}
      </SettingsHeader>

      {venues.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
            <Building2 className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <p className="text-sm text-zinc-500">No venues yet.</p>
        </Card>
      ) : (
        <div className="animate-in-stagger grid gap-3 sm:grid-cols-2">
          {venues.map((venue) => {
            const r = readiness.get(venue.id);
            return (
              <Link key={venue.id} href={`/admin/settings?venue=${venue.slug}`}>
                <Card interactive className={`flex items-center gap-3 ${!venue.active ? "opacity-60" : ""}`}>
                  {venue.logoImageType || venue.logoUrl ? (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-white p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={venue.logoImageType ? `/api/venue-logo/${venue.slug}?v=${venue.updatedAt.getTime()}` : venue.logoUrl!}
                        alt=""
                        className="max-h-full max-w-full object-contain"
                      />
                    </span>
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-soft-text)]">
                      <Building2 className="h-4.5 w-4.5" strokeWidth={2} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-zinc-900">{venue.name}</span>
                      {!venue.active ? (
                        <Badge variant="neutral">Closed down</Badge>
                      ) : r?.left ? (
                        <Badge variant="warning">{r.left} to set up</Badge>
                      ) : r?.live ? (
                        <Badge variant="success">Taking bookings</Badge>
                      ) : (
                        <Badge variant="neutral">Paused</Badge>
                      )}
                    </div>
                    {venue.address && <p className="mt-0.5 truncate text-sm text-zinc-500">{venue.address}</p>}
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300" strokeWidth={2.25} />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
