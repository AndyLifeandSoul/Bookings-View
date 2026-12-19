import type { TopBarNavItem } from "@/components/top-bar";

/**
 * The one top bar every owner and manager sees, in the same order wherever
 * they are. Inside a venue (the diary and its tools) Diary, Enquiries and
 * Messages open that venue; elsewhere Diary opens the venue picker. Floor
 * and Guest list are one venue's day, so for managers they sit in the
 * diary's toolbar. Staff logins get the short bar in the staff layout.
 */
export function managerNav(opts: {
  venueSlug?: string;
  unread: number;
  enquiries?: number;
  isHq?: boolean;
}): TopBarNavItem[] {
  const v = opts.venueSlug;
  const count = (label: string, n?: number) => (n && n > 0 ? `${label} (${n})` : label);
  return [
    { href: "/admin", label: "Home", exact: true, icon: "home" },
    { href: v ? `/staff/${v}/diary` : "/admin/diary", label: "Diary", icon: "calendar", fallback: !!v },
    { href: v ? `/staff/${v}/enquiries` : "/admin/enquiries", label: count("Enquiries", opts.enquiries), icon: "inbox" },
    { href: v ? `/staff/${v}/messages` : "/admin/messages", label: count("Messages", opts.unread), icon: "messages" },
    { href: "/admin/bookings", label: "Bookings", icon: "bookings" },
    { href: "/admin/customers", label: "Customers", icon: "customers" },
    { href: "/admin/reports", label: "Reports", icon: "reports" },
    { href: v ? `/admin/settings?venue=${v}` : "/admin/settings", label: "Settings", icon: "settings", fallback: !v },
    ...(opts.isHq ? [{ href: "/hq", label: "HQ", icon: "hq" as const }] : []),
  ];
}
