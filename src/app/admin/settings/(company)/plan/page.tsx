import Link from "next/link";
import { BookOpen, LifeBuoy } from "lucide-react";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { LICENCE_LABEL, monthlyPence, ownerReminder, pounds, type LicenceStatus } from "@/lib/hq/licence";
import { SUPPORT_HOURS_TEXT } from "@/lib/support/hours";
import { SettingsHeader, Block } from "@/components/settings-ui";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const longDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Plan and support: your Book Me In plan as HQ has it recorded, and how to get help. */
export default async function PlanPage() {
  const session = await requireAdminSession();
  const company = await asSystem("plan", () =>
    prisma.company.findUniqueOrThrow({
      where: { id: session.companyId },
      select: { name: true, licenceStatus: true, pricePerVenuePence: true, venuesBilled: true, licenceStartsOn: true, paidUntil: true, billingName: true, billingEmail: true, _count: { select: { venues: { where: { active: true } } } } },
    }),
  );
  const reminder = ownerReminder(company, new Date());
  const monthly = monthlyPence(company, company._count.venues);
  const venues = company.venuesBilled ?? company._count.venues;
  const isOwner = session.role === "OWNER";

  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader title="Plan and support" intro="Your Book Me In plan, and how to reach us. One-month rolling: no long contract." />
      {isOwner && (
        <Block title="Your plan">
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-zinc-500">Status</dt>
              <dd className="mt-0.5 flex items-center gap-2 font-medium text-zinc-900">
                {LICENCE_LABEL[company.licenceStatus as LicenceStatus] ?? company.licenceStatus}
                {reminder && <Badge variant={reminder.kind === "lapsed" ? "danger" : "warning"}>{reminder.kind === "lapsed" ? "Renewal overdue" : "Renewal due soon"}</Badge>}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Price</dt>
              <dd className="mt-0.5 font-medium text-zinc-900">
                {pounds(company.pricePerVenuePence)} per venue per month
                {monthly > 0 && <span className="font-normal text-zinc-500"> ({venues} {venues === 1 ? "venue" : "venues"}, {pounds(monthly)} a month)</span>}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Paid up to</dt>
              <dd className="mt-0.5 font-medium text-zinc-900">{company.paidUntil ? longDate(company.paidUntil) : "Not recorded yet"}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Billing contact</dt>
              <dd className="mt-0.5 font-medium text-zinc-900">
                {company.billingName ?? "Not set"}
                {company.billingEmail && <span className="font-normal text-zinc-500"> · {company.billingEmail}</span>}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-zinc-500">
            Something wrong, or want to add or remove a venue?{" "}
            <Link href="/support?topic=BILLING" className="font-medium text-[var(--accent)] underline">
              Send us a billing request
            </Link>
            . Your bookings never stop because of a payment date.
          </p>
        </Block>
      )}
      <Block title="Getting help" note={SUPPORT_HOURS_TEXT}>
        <div className="flex flex-wrap gap-2">
          <Link href="/help" className={buttonStyles("secondary", "sm")}>
            <BookOpen className="h-3.5 w-3.5" strokeWidth={2.25} />
            Read the guide
          </Link>
          <Link href="/support" className={buttonStyles("primary", "sm")}>
            <LifeBuoy className="h-3.5 w-3.5" strokeWidth={2.25} />
            Chat or send a request
          </Link>
        </div>
      </Block>
    </div>
  );
}
