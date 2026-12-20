"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Building2, LifeBuoy, Inbox, History, Settings } from "lucide-react";

const ITEMS = [
  { href: "/hq", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/hq/companies", label: "Companies", icon: Building2 },
  { href: "/hq/support", label: "Support", icon: LifeBuoy, countKey: "support" },
  { href: "/hq/enquiries", label: "Website enquiries", icon: Inbox, countKey: "enquiries" },
  { href: "/hq/activity", label: "Activity", icon: History },
  { href: "/hq/settings", label: "HQ settings", icon: Settings },
] as const;

/** HQ's own section list, down the left. */
export function HqNav({ counts }: { counts: { support: number; enquiries: number } }) {
  const pathname = usePathname();
  return (
    <nav aria-label="HQ" className="flex flex-col gap-0.5 text-sm">
      {ITEMS.map((item) => {
        const active = "exact" in item && item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const n = "countKey" in item ? counts[item.countKey] : 0;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 transition-colors ${
              active ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-soft-text)]" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={2} />
            <span className="flex-1">{item.label}</span>
            {n > 0 && <span className="rounded-full bg-[var(--accent)] px-1.5 text-xs font-semibold text-white">{n}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
