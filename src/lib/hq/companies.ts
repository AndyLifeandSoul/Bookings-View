import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { monthlyPence, ownerReminder, daysLeft } from "@/lib/hq/licence";

/** Every company with what HQ needs at a glance: licence, venues, value, open support. */
export async function hqCompanyRows() {
  const today = new Date();
  const companies = await asSystem("hq", () =>
    prisma.company.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        licenceStatus: true,
        pricePerVenuePence: true,
        venuesBilled: true,
        paidUntil: true,
        createdAt: true,
        venues: { select: { active: true, onlineBookingLive: true, launchedAt: true } },
        _count: { select: { supportThreads: { where: { status: { not: "RESOLVED" } } } } },
      },
    }),
  );
  return companies.map((c) => {
    const activeVenues = c.venues.filter((v) => v.active).length;
    return {
      ...c,
      activeVenues,
      liveVenues: c.venues.filter((v) => v.active && v.onlineBookingLive && v.launchedAt).length,
      monthly: monthlyPence(c, activeVenues),
      reminder: ownerReminder(c, today),
      daysLeft: daysLeft(c.paidUntil, today),
      openSupport: c._count.supportThreads,
    };
  });
}

export type HqCompanyRow = Awaited<ReturnType<typeof hqCompanyRows>>[number];
