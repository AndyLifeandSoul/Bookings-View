import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SettingsSidebar } from "@/components/settings-sidebar";
import { VenueSwitcher } from "@/components/venue-switcher";
import type { BusinessType } from "@/lib/business/business-type";

/**
 * The frame around every settings page: a breadcrumb back to all settings,
 * the venue switcher when there's more than one venue, and the grouped
 * settings list down the left (it folds away on phones, where the
 * breadcrumb leads back to the tiles instead).
 */
export function SettingsShell({
  slug,
  role,
  businessType,
  crumb,
  venues,
  children,
}: {
  /** The venue these settings are for; null on company pages with no venue yet. */
  slug: string | null;
  role: string;
  businessType: BusinessType;
  /** What sits after "Settings" in the breadcrumb: a venue name, or a company page's name. */
  crumb: string;
  venues?: { id: string; slug: string; name: string }[];
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="border-b border-zinc-200 bg-white/80 px-4 py-4 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-[120rem] flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <Link href={slug ? `/admin/settings?venue=${slug}` : "/admin/settings"} className="text-sm text-zinc-500 transition-colors hover:text-zinc-800">
              Settings
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-300" strokeWidth={2.5} />
            <h1 className="truncate text-lg font-semibold tracking-tight text-zinc-900">{crumb}</h1>
          </div>
          {venues && venues.length > 1 && slug && <VenueSwitcher venues={venues} currentSlug={slug} />}
        </div>
      </div>
      <div className="flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto flex max-w-[120rem] gap-10">
          <aside className="hidden w-56 shrink-0 lg:block">
            <div className="sticky top-[calc(var(--topbar-h,56px)+24px)]">
              <SettingsSidebar slug={slug} role={role} businessType={businessType} />
            </div>
          </aside>
          <div className="animate-in min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </>
  );
}
