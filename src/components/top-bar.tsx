"use client";

import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { captureCurrentPage } from "@/components/support/page-shot";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  LayoutGrid,
  ListChecks,
  LayoutDashboard,
  CalendarDays,
  Inbox,
  ClipboardList,
  Settings,
  Users,
  UserCog,
  MessageSquare,
  ShieldCheck,
  LifeBuoy,
  Building,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { LogoutButton } from "@/components/logout-button";

/**
 * Icon lookup by name rather than taking a component reference directly:
 * navItems is built in a Server Component layout.tsx and passed as a prop
 * into this Client Component, and a function/class value (which a React
 * component is) can't cross that boundary, only plain serialisable data
 * can. A string key here is what stays serialisable.
 */
const ICONS = {
  home: LayoutDashboard,
  calendar: CalendarDays,
  inbox: Inbox,
  bookings: ClipboardList,
  settings: Settings,
  customers: Users,
  staff: UserCog,
  messages: MessageSquare,
  reports: BarChart3,
  guestlist: ListChecks,
  floor: LayoutGrid,
  hq: Building,
} satisfies Record<string, LucideIcon>;

export type TopBarIconName = keyof typeof ICONS;

export interface TopBarNavItem {
  href: string;
  label: string;
  icon?: TopBarIconName;
  /** Only ever active on an exact pathname match (used for "Home", otherwise every sub-route would also light it up as a startsWith("/admin") match). */
  exact?: boolean;
  /** The tab to fall back to when no item's href prefix-matches the current path at all, e.g. Settings for a venue-scoped /admin/[venueSlug]/... page, since those aren't literally under /admin/settings in the URL. At most one item per nav should set this. */
  fallback?: boolean;
}

/**
 * Shared chrome for both the /admin and /staff/[venueSlug] apps, one dark
 * bar with the Book Me In mark, this app's top-level tabs (Home/Settings/
 * Customers for admin, Diary/Enquiries/Messages for staff, see each
 * layout.tsx for how the tab list is built), and the signed-in user plus
 * sign out on the right. Rendered once per layout, above whatever that
 * section's own page/sub-nav puts below it, this is what makes every page
 * in the app share one consistent "this is a real tool" frame instead of
 * each page inventing its own header.
 *
 * Client component so it can highlight the active tab off the real current
 * pathname via usePathname() - a Server Component has no clean way to read
 * that, and it can't take a JS function/component as a prop from one (see
 * ActionForm's doc comment, and this component's own ICONS lookup above for
 * why icons are passed as string names instead) so the matching rules
 * above are plain booleans/strings instead.
 */
export function TopBar({
  navItems,
  userName,
  userRole,
  rightExtra,
}: {
  navItems: TopBarNavItem[];
  userName: string;
  userRole: string;
  rightExtra?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const exactHit = navItems.find((item) => item.exact && pathname === item.href);
  const prefixHit = !exactHit
    ? [...navItems]
        .filter((item) => !item.exact && (pathname === item.href || pathname.startsWith(`${item.href}/`)))
        .sort((a, b) => b.href.length - a.href.length)[0]
    : undefined;
  // Help and support have their own button, so no tab lights up there.
  const ownSection = pathname.startsWith("/help") || pathname.startsWith("/support");
  const fallbackHit = !exactHit && !prefixHit && !ownSection ? navItems.find((item) => item.fallback) : undefined;
  const activeHref = (exactHit ?? prefixHit ?? fallbackHit)?.href;

  // Publishes the bar's height (it wraps to two lines on narrower screens)
  // as --topbar-h, so the diary's sticky columns sit just under it.
  // Phones and narrow tablets: the tabs and account links fold into a menu
  // instead of spilling across several lines.
  const [menuOpen, setMenuOpen] = useState(false);
  const activeLabel = navItems.find((item) => item.href === activeHref)?.label;
  // A long tab list (Admin has nine) only fits in one line from xl up, so it folds into the menu sooner.
  const bp = navItems.length > 6 ? XL : LG;

  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--topbar-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={bar} className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-900/95 backdrop-blur supports-[backdrop-filter]:bg-zinc-900/85 print:hidden">
      <div className={`flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 ${bp.row}`}>
        <Link href="/" className="flex shrink-0 items-center text-white">
          <BrandLogo markSize={24} textClassName="text-[15px]" />
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-controls="topbar-menu"
          className={`ml-auto flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 ${bp.toggle}`}
        >
          {!menuOpen && activeLabel && <span className="max-w-[10rem] truncate text-zinc-400">{activeLabel}</span>}
          {menuOpen ? <X className="h-5 w-5" strokeWidth={2} /> : <Menu className="h-5 w-5" strokeWidth={2} />}
          <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
        </button>

        <div
          id="topbar-menu"
          className={`${menuOpen ? "flex" : "hidden"} w-full flex-col gap-3 pb-1 ${bp.panel}`}
        >
        <nav className={`flex flex-col gap-1 ${bp.nav}`} onClick={() => setMenuOpen(false)}>
          {navItems.map((item) => {
            const Icon = item.icon ? ICONS[item.icon] : undefined;
            const isActive = item.href === activeHref;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-2 text-sm font-medium transition-all duration-150 ${bp.link} ${
                  isActive
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                }`}
              >
                {/* With a long bar, laptop widths drop the icons so it stays on one line. */}
                {Icon && <Icon className={`h-3.5 w-3.5 ${navItems.length > 6 ? "xl:hidden min-[1440px]:block" : ""}`} strokeWidth={2.25} />}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={`flex flex-wrap items-center gap-4 border-t border-zinc-800 pt-3 ${bp.account}`}>
          {rightExtra}
          <Link
            href="/help"
            onClick={(e) => {
              // Keep a picture of this page for a request, then go to Help.
              if (e.metaKey || e.ctrlKey || pathname.startsWith("/help") || pathname.startsWith("/support")) return;
              e.preventDefault();
              captureCurrentPage().finally(() => router.push("/help"));
            }}
            className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium transition-colors ${pathname.startsWith("/support") || pathname.startsWith("/help") ? "bg-white/10 text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"}`}
          >
            <LifeBuoy className="h-4 w-4" strokeWidth={2} />
            Help
          </Link>
          <div className={`text-xs leading-tight ${bp.user}`}>
            <div className="font-medium text-zinc-200">{userName}</div>
            <div className="text-zinc-500">{roleLabel(userRole)}</div>
          </div>
          <Link href="/account/security" title="Sign-in security" aria-label="Sign-in security" className="text-zinc-400 transition-colors hover:text-white">
            <ShieldCheck className="h-4 w-4" strokeWidth={2} />
          </Link>
          <span className="[&_button]:text-zinc-400 [&_button:hover]:text-white">
            <LogoutButton />
          </span>
        </div>
        </div>
      </div>
    </div>
  );
}

/** Where the bar switches between the phone menu and the full row of tabs (written out in full so Tailwind sees every class). */
const LG = {
  row: "lg:flex-nowrap lg:px-8",
  toggle: "lg:hidden",
  panel: "lg:flex lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:gap-4 lg:pb-0",
  nav: "lg:flex-1 lg:flex-row lg:flex-wrap lg:items-center",
  link: "lg:py-1.5",
  account: "lg:flex-nowrap lg:border-0 lg:pt-0",
  user: "lg:hidden lg:text-right xl:block",
};
const XL = {
  row: "xl:flex-nowrap xl:px-8",
  toggle: "xl:hidden",
  panel: "xl:flex xl:w-auto xl:flex-1 xl:flex-row xl:items-center xl:gap-4 xl:pb-0",
  nav: "xl:flex-1 xl:flex-row xl:flex-wrap xl:items-center",
  link: "xl:py-1.5",
  account: "xl:flex-nowrap xl:border-0 xl:pt-0",
  user: "xl:text-right",
};

function roleLabel(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}
