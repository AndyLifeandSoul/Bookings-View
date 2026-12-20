import { prisma } from "@/lib/db/client";
import { venueReadiness } from "@/lib/admin/readiness";
import { paymentConnection } from "@/lib/admin/payment-connection";
import { ownerReminder } from "@/lib/hq/licence";

export type TileTone = "ok" | "warn" | "quiet";
export interface TileStatus {
  text: string;
  tone: TileTone;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The one line under each Settings tile: what's set up, or what still needs
 * doing (warn). Worked out from the venue's settings each time, so it is
 * never out of step with the pages.
 */
export async function venueTileStatuses(venueId: string): Promise<Record<string, TileStatus>> {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [readiness, venue, openDays, specialDates, tables, areas, types, menus, extras, offers, customEmails] = await Promise.all([
    venueReadiness(venueId),
    prisma.venue.findUniqueOrThrow({
      where: { id: venueId },
      select: { onlineBookingLive: true, refundCutoffHours: true, notificationEmail: true, email: true },
    }),
    prisma.openingHours.findMany({ where: { venueId }, select: { dayOfWeek: true } }),
    prisma.openingHoursOverride.count({ where: { venueId, dateTo: { gte: today } } }),
    prisma.table.count({ where: { venueId, active: true } }),
    prisma.area.count({ where: { venueId } }),
    prisma.bookingType.count({ where: { venueId, active: true } }),
    prisma.menu.count({ where: { venueId, active: true } }),
    prisma.addOn.count({ where: { venueId, active: true } }),
    prisma.promoCode.count({ where: { venueId, active: true } }),
    prisma.emailCopy.count({ where: { venueId } }),
  ]);
  const item = (key: string) => readiness.items.find((i) => i.key === key);
  const connection = await paymentConnection(venueId);
  const contact = item("contact");
  const brand = item("brand");
  const payments = item("payments");
  const menusLinked = item("menus");
  const days = new Set(openDays.map((d) => d.dayOfWeek)).size;

  return {
    profile: !contact?.done
      ? { text: "Add your email and address", tone: "warn" }
      : brand?.done
        ? { text: "Contact details, logo and colour set", tone: "ok" }
        : { text: "Add your logo and colour", tone: "quiet" },
    hours:
      days === 0
        ? { text: "No opening hours yet", tone: "warn" }
        : { text: `Open ${days === 7 ? "every day" : `${days} days a week`}${specialDates ? `, ${plural(specialDates, "special date")} coming up` : ""}`, tone: "ok" },
    tables:
      tables === 0
        ? { text: item("tables")?.done ? "Not needed for your booking types" : "No tables yet", tone: item("tables")?.done ? "quiet" : "warn" }
        : { text: `${plural(tables, "table")}${areas ? ` in ${plural(areas, "area")}` : ""}`, tone: "ok" },
    types: types === 0 ? { text: "Nothing to book yet", tone: "warn" } : { text: `${types} taking bookings`, tone: "ok" },
    rules: readiness.paused
      ? { text: "Online booking is paused", tone: "warn" }
      : { text: `Free cancellation up to ${venue.refundCutoffHours} hours before`, tone: "ok" },
    payments:
      connection.kind === "connected"
        ? { text: connection.live ? "Connected" : "Connected in test mode", tone: connection.live ? "ok" : "warn" }
        : connection.kind === "managed"
          ? { text: "Set up by Book Me In", tone: "ok" }
          : !payments?.done
            ? { text: "Needs connecting", tone: "warn" }
            : { text: "Not connected, nothing takes payment yet", tone: "quiet" },
    emails: { text: customEmails ? `${customEmails} of 3 in your own words` : "Standard wording", tone: "ok" },
    menus: !menusLinked?.done ? { text: "A booking type needs a menu", tone: "warn" } : menus ? { text: plural(menus, "menu"), tone: "ok" } : { text: "None yet", tone: "quiet" },
    extras: extras ? { text: `${extras} on offer`, tone: "ok" } : { text: "None yet", tone: "quiet" },
    offers: offers ? { text: `${plural(offers, "code")} running`, tone: "ok" } : { text: "None yet", tone: "quiet" },
    "booking-page": readiness.live
      ? { text: "Live and taking bookings", tone: "ok" }
      : readiness.paused
        ? { text: "Paused", tone: "warn" }
        : { text: "Not live yet", tone: "warn" },
    import: { text: "From another booking system", tone: "quiet" },
  };
}

/** Company tiles: logins and venues. Plan and support comes from the licence (see lib/hq). */
export async function companyTileStatuses(companyId: string): Promise<Record<string, TileStatus>> {
  const [logins, twoStep, venues] = await Promise.all([
    prisma.staffUser.count({ where: { companyId, active: true } }),
    prisma.staffUser.count({ where: { companyId, active: true, totpEnabledAt: { not: null } } }),
    prisma.venue.count({ where: { companyId, active: true } }),
  ]);
  return {
    team: { text: `${plural(logins, "login")}, ${twoStep} with two-step sign-in`, tone: "ok" },
    venues: { text: plural(venues, "venue"), tone: "ok" },
    plan: { text: "Your plan, help and support", tone: "quiet" },
    ...(await planStatus(companyId)),
  };
}

async function planStatus(companyId: string): Promise<Record<string, TileStatus>> {
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { licenceStatus: true, paidUntil: true, pricePerVenuePence: true, venuesBilled: true } });
  const r = c ? ownerReminder(c, new Date()) : null;
  if (!r) return {};
  return { plan: { text: r.kind === "lapsed" ? "Renewal overdue" : "Renewal due soon", tone: "warn" } };
}
