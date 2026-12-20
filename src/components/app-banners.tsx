import Link from "next/link";
import { Eye, CalendarClock } from "lucide-react";
import type { LiveSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { ownerReminder } from "@/lib/hq/licence";

const longDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/**
 * Notices across the top of the app: HQ viewing a company read-only, and,
 * for owners, the licence reminder 14 days before it runs out and after.
 * Bookings carry on whatever the licence says.
 */
export async function AppBanners({ session }: { session: LiveSession }) {
  const company =
    session.role === "OWNER"
      ? await asSystem("banner", () =>
          prisma.company.findUnique({ where: { id: session.companyId }, select: { licenceStatus: true, paidUntil: true, pricePerVenuePence: true, venuesBilled: true } }),
        )
      : null;
  const reminder = company ? ownerReminder(company, new Date()) : null;
  if (!session.viewingAs && !reminder) return null;
  return (
    <div className="flex flex-col">
      {session.viewingAs && (
        <div className="flex flex-wrap items-center justify-center gap-3 bg-violet-600 px-4 py-2 text-sm text-white">
          <Eye className="h-4 w-4" strokeWidth={2.25} />
          <span>
            Viewing <strong>{session.viewingAs.companyName}</strong> as its owner. Read-only: nothing can be changed.
          </span>
          <Link href="/hq/exit-view" className="rounded-md bg-white/15 px-2.5 py-1 font-medium hover:bg-white/25">
            Back to HQ
          </Link>
        </div>
      )}
      {reminder && !session.viewingAs && (
        <div className={`flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-sm ${reminder.kind === "lapsed" ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-900"}`}>
          <CalendarClock className="h-4 w-4" strokeWidth={2.25} />
          <span>
            {reminder.kind === "due"
              ? `Your Book Me In plan is paid up to ${company?.paidUntil ? longDate(company.paidUntil) : "soon"}.`
              : "Your Book Me In plan has run out. Your bookings carry on as normal, but please get in touch to renew."}
          </span>
          <Link href="/admin/settings/plan" className="font-semibold underline">
            Plan and support
          </Link>
        </div>
      )}
    </div>
  );
}
