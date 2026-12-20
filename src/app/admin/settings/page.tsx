import Link from "next/link";
import { CheckCircle2, Circle, ChevronRight, Building2 } from "lucide-react";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { pickSettingsVenue } from "@/lib/admin/settings-venue";
import { settingsGroupsFor } from "@/lib/admin/settings-map";
import { getBusinessType } from "@/lib/business/get-business-type";
import { venueTileStatuses, companyTileStatuses, type TileStatus } from "@/lib/admin/settings-status";
import { venueReadiness } from "@/lib/admin/readiness";
import { SettingsIcon } from "@/components/settings-icon";
import { VenueSwitcher } from "@/components/venue-switcher";
import { RememberSettingsVenue } from "@/components/remember-settings-venue";
import { Card } from "@/components/ui/card";
import { buttonStyles } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const TONE: Record<TileStatus["tone"], string> = {
  ok: "text-zinc-500",
  warn: "text-amber-700",
  quiet: "text-zinc-400",
};

/**
 * Settings home: every setting as a tile, in five groups, each with a line
 * saying how it's set up. Until a venue is taking bookings, its setup
 * checklist sits on top. Venue tiles are for the venue picked at the top;
 * "Your business" tiles are for the whole company.
 */
export default async function SettingsHome({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const session = await requireAdminSession();
  const { venue: asked } = await searchParams;
  const { venue, venues } = await pickSettingsVenue(session, asked);
  const businessType = await getBusinessType(session.companyId);
  const groups = settingsGroupsFor(session.role, businessType);

  const [venueStatus, companyStatus, readiness] = await Promise.all([
    venue ? venueTileStatuses(venue.id) : Promise.resolve({} as Record<string, TileStatus>),
    companyTileStatuses(session.companyId),
    venue ? venueReadiness(venue.id) : Promise.resolve(null),
  ]);
  const required = readiness?.items.filter((i) => i.required) ?? [];
  const requiredLeft = required.filter((i) => !i.done).length;
  const showChecklist = readiness && (!readiness.live || requiredLeft > 0);

  return (
    <div className="animate-in page">
      {venue && <RememberSettingsVenue slug={venue.slug} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Settings</h1>
          {venue && <p className="mt-1 text-sm text-zinc-500">Showing {venue.name}. Your business settings cover every venue.</p>}
        </div>
        {venues.length > 1 && venue && <VenueSwitcher venues={venues} currentSlug={venue.slug} />}
      </div>

      {!venue && (
        <Card className="mt-6 flex flex-col items-center gap-3 py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
            <Building2 className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <p className="text-sm text-zinc-500">You haven&apos;t added a venue yet.</p>
          {session.role === "OWNER" && (
            <Link href="/admin/settings/new-venue" className={buttonStyles("primary", "sm")}>
              Add your first venue
            </Link>
          )}
        </Card>
      )}

      {showChecklist && venue && readiness && (
        <Card className="mt-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Get {venue.name} ready for bookings</h2>
              <p className="mt-0.5 text-sm text-zinc-500">
                {readiness.paused
                  ? "Online booking is paused. Switch it back on in Booking rules."
                  : requiredLeft === 0
                    ? "Everything needed is done. Ask us to go live: we check it over and switch your booking page on."
                    : `${required.length - requiredLeft} of ${required.length} essentials done. When they're all done, we check it over and switch your booking page on.`}
              </p>
            </div>
            {readiness.paused ? (
              <Link href={`/admin/${venue.slug}/rules`} className={buttonStyles("primary", "sm")}>
                Booking rules
              </Link>
            ) : (
              requiredLeft === 0 &&
              !readiness.launched && (
                <Link href={`/support?topic=CHANGE&venue=${venue.slug}&subject=${encodeURIComponent(`Please switch ${venue.name} on for online bookings`)}`} className={buttonStyles("primary", "sm")}>
                  Ask us to go live
                </Link>
              )
            )}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round(((required.length - requiredLeft) / Math.max(1, required.length)) * 100)}%` }} />
          </div>
          <ul className="mt-4 grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
            {readiness.items.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-zinc-50">
                  {item.done ? (
                    <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" strokeWidth={2} />
                  ) : (
                    <Circle className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${item.required ? "text-amber-500" : "text-zinc-300"}`} strokeWidth={2} />
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-zinc-900">
                      {item.label}
                      {!item.required && <span className="ml-1.5 text-xs font-normal text-zinc-400">Recommended</span>}
                    </span>
                    {!item.done && <span className="block text-xs text-zinc-500">{item.detail}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-8 flex flex-col gap-8">
        {groups
          .filter((g) => g.company || venue)
          .map((g) => (
            <section key={g.key}>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                {g.label}
                {g.company && <span className="ml-2 font-normal normal-case tracking-normal text-zinc-400">for every venue</span>}
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {g.tiles.map((t) => {
                  const status = (g.company ? companyStatus : venueStatus)[t.key];
                  return (
                    <Link key={t.key} href={t.href(venue?.slug ?? "")} className="group">
                      <Card interactive className="flex h-full items-start gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            status?.tone === "warn" ? "bg-amber-50 text-amber-700" : "bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                          }`}
                        >
                          <SettingsIcon name={t.icon} className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-zinc-900">{t.label}</span>
                          {status && <span className={`mt-0.5 block text-xs ${TONE[status.tone]}`}>{status.text}</span>}
                        </span>
                        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-zinc-300 transition-colors group-hover:text-zinc-500" strokeWidth={2.25} />
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
      </div>
    </div>
  );
}
