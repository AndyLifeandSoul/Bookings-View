/**
 * The shape of Settings: five groups of tiles, each tile one focused page.
 * Used by the Settings home (tiles with a status), the sidebar on every
 * settings page, and the help guide's links, so a page is named the same
 * way everywhere.
 *
 * Venue tiles take the venue's slug; company tiles ("Your business") are
 * for the whole company and only owners see them.
 */
import { businessInfo, type BusinessFeatures, type BusinessType } from "@/lib/business/business-type";

export type SettingsIcon =
  | "store"
  | "clock"
  | "grid"
  | "tag"
  | "rules"
  | "card"
  | "mail"
  | "menu"
  | "gift"
  | "offer"
  | "globe"
  | "upload"
  | "team"
  | "venues"
  | "plan";

export interface SettingsTile {
  key: string;
  label: string;
  icon: SettingsIcon;
  /** Where it opens. Venue tiles get the venue's slug. */
  href: (slug: string) => string;
  /** Other addresses that belong to this tile, so the sidebar marks it while you're on them. */
  also?: (slug: string) => string[];
  ownerOnly?: boolean;
  /** Only for businesses that have this (see lib/business/business-type.ts). */
  needs?: keyof BusinessFeatures;
}

export interface SettingsGroup {
  key: string;
  label: string;
  /** Company-wide rather than per venue. */
  company?: boolean;
  tiles: SettingsTile[];
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    key: "venue",
    label: "Your venue",
    tiles: [
      { key: "profile", label: "Venue profile", icon: "store", href: (s) => `/admin/${s}/details` },
      { key: "hours", label: "Hours and closures", icon: "clock", href: (s) => `/admin/${s}/hours` },
      { key: "tables", label: "Tables and floor plan", icon: "grid", href: (s) => `/admin/${s}/tables`, also: (s) => [`/admin/${s}/floor-plan`], needs: "tables" },
    ],
  },
  {
    key: "bookings",
    label: "Bookings",
    tiles: [
      { key: "types", label: "Booking types", icon: "tag", href: (s) => `/admin/${s}/booking-types` },
      { key: "rules", label: "Booking rules", icon: "rules", href: (s) => `/admin/${s}/rules` },
      { key: "payments", label: "Payments", icon: "card", href: (s) => `/admin/${s}/payments`, ownerOnly: true },
    ],
  },
  {
    key: "guests",
    label: "Guests and selling",
    tiles: [
      { key: "emails", label: "Emails and alerts", icon: "mail", href: (s) => `/admin/${s}/emails` },
      { key: "menus", label: "Food and drink menus", icon: "menu", href: (s) => `/admin/${s}/menus`, needs: "preOrders" },
      { key: "extras", label: "Extras", icon: "gift", href: (s) => `/admin/${s}/extras` },
      { key: "offers", label: "Offer codes", icon: "offer", href: (s) => `/admin/${s}/offers` },
    ],
  },
  {
    key: "get-bookings",
    label: "Get bookings",
    tiles: [
      { key: "booking-page", label: "Booking page and website", icon: "globe", href: (s) => `/admin/${s}/booking-page` },
      { key: "import", label: "Import bookings", icon: "upload", href: (s) => `/admin/${s}/import` },
    ],
  },
  {
    key: "business",
    label: "Your business",
    company: true,
    tiles: [
      { key: "team", label: "Team and logins", icon: "team", href: () => `/admin/staff`, ownerOnly: true },
      { key: "venues", label: "Venues", icon: "venues", href: () => `/admin/settings/venues`, also: () => [`/admin/settings/new-venue`] },
      { key: "plan", label: "Plan and support", icon: "plan", href: () => `/admin/settings/plan` },
    ],
  },
];

/**
 * The groups a login can see: managers don't get owner-only tiles, and a
 * business only gets the tiles its kind of business uses (no tables for a
 * course provider).
 */
export function settingsGroupsFor(role: string, businessType?: BusinessType): SettingsGroup[] {
  const has = businessInfo(businessType).features;
  return SETTINGS_GROUPS.map((g) => ({
    ...g,
    tiles: g.tiles.filter((t) => (!t.ownerOnly || role === "OWNER") && (!t.needs || has[t.needs])),
  })).filter((g) => g.tiles.length > 0);
}
