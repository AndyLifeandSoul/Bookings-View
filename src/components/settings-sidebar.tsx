"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { SettingsIcon } from "@/components/settings-icon";
import { settingsGroupsFor } from "@/lib/admin/settings-map";
import type { BusinessType } from "@/lib/business/business-type";

/**
 * The list down the left of every settings page: the same five groups as
 * the Settings home, so you can hop between pages without going back.
 * Venue pages use the venue's slug; company pages pass the venue last used.
 */
export function SettingsSidebar({ slug, role, businessType }: { slug: string | null; role: string; businessType: BusinessType }) {
  const pathname = usePathname();
  const groups = settingsGroupsFor(role, businessType).filter((g) => g.company || slug);
  const isActive = (href: string, also: string[]) =>
    [href, ...also].some((h) => pathname === h || pathname.startsWith(`${h}/`));

  return (
    <nav aria-label="Settings" className="flex flex-col gap-5 text-sm">
      <Link
        href={slug ? `/admin/settings?venue=${slug}` : "/admin/settings"}
        className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 font-medium transition-colors ${
          pathname === "/admin/settings" ? "bg-[var(--accent-soft)] text-[var(--accent-soft-text)]" : "text-zinc-700 hover:bg-zinc-100"
        }`}
      >
        <LayoutGrid className="h-4 w-4" strokeWidth={2} />
        All settings
      </Link>
      {groups.map((g) => (
        <div key={g.key} className="flex flex-col gap-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{g.label}</p>
          {g.tiles.map((t) => {
            const href = t.href(slug ?? "");
            const active = isActive(href, t.also?.(slug ?? "") ?? []);
            return (
              <Link
                key={t.key}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 transition-colors ${
                  active ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-soft-text)]" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
              >
                <SettingsIcon name={t.icon} className="h-4 w-4 shrink-0" />
                {t.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
