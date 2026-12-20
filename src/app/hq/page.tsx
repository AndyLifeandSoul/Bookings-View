import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { hqCompanyRows } from "@/lib/hq/companies";
import { pounds } from "@/lib/hq/licence";
import { fmtMoney, isOverdue } from "@/lib/invoices/invoice";
import { Card } from "@/components/ui/card";
import { LicenceBadge } from "./licence-badge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Book Me In HQ" };

const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** HQ at a glance: money, renewals, support waiting and new website enquiries. */
export default async function HqOverview() {
  await requireHqSession();
  const rows = await hqCompanyRows();
  const [openThreads, enquiries, settings, unpaid] = await asSystem("hq", () =>
    Promise.all([
      prisma.supportThread.findMany({
        where: { status: { not: "RESOLVED" } },
        orderBy: { lastMessageAt: "desc" },
        take: 6,
        select: { id: true, subject: true, status: true, kind: true, lastMessageAt: true, hqReadAt: true, company: { select: { name: true } } },
      }),
      prisma.websiteEnquiry.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { id: true, name: true, company: true, venues: true, createdAt: true } }),
      prisma.hqSetting.findUnique({ where: { id: "hq" } }),
      prisma.invoice.findMany({ where: { status: "SENT" }, orderBy: { dueOn: "asc" }, select: { id: true, number: true, dueOn: true, totalPence: true, company: { select: { id: true, name: true } } } }),
    ]),
  );
  const today = new Date();
  const overdue = unpaid.filter((i) => isOverdue("SENT", i.dueOn, today));
  const paying = rows.filter((r) => r.licenceStatus === "ACTIVE");
  const mrr = rows.reduce((s, r) => s + r.monthly, 0);
  const attention = rows.filter((r) => r.reminder || r.licenceStatus === "LAPSED");

  const stats = [
    { label: "Monthly value", value: pounds(mrr), note: `${paying.length} paying ${paying.length === 1 ? "company" : "companies"}` },
    { label: "Venues", value: String(rows.reduce((s, r) => s + r.activeVenues, 0)), note: `${rows.reduce((s, r) => s + r.liveVenues, 0)} taking bookings` },
    { label: "Unpaid invoices", value: fmtMoney(unpaid.reduce((t, i) => t + i.totalPence, 0)), note: overdue.length ? `${overdue.length} overdue` : `${unpaid.length} waiting, none overdue` },
    { label: "Support waiting", value: String(openThreads.filter((t) => t.status === "OPEN").length), note: settings?.chatOnline ? "You're online for chat" : "Chat is offline" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Overview</h1>
        <p className="mt-1 text-sm text-zinc-500">Every company on Book Me In, what they pay, and what needs you.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="flex flex-col gap-0.5">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">{s.label}</span>
            <span className="text-2xl font-semibold tabular-nums text-zinc-900">{s.value}</span>
            {s.note && <span className="text-xs text-zinc-500">{s.note}</span>}
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="text-sm font-semibold text-zinc-900">Licences needing attention</h2>
          <Card padded={false} className="mt-2 divide-y divide-zinc-100">
            {attention.length === 0 ? (
              <p className="px-4 py-3 text-sm text-zinc-500">Nothing due in the next 14 days.</p>
            ) : (
              attention.map((r) => (
                <Link key={r.id} href={`/hq/companies/${r.id}?tab=licence`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                  <span className="text-sm font-medium text-zinc-900">{r.name}</span>
                  <span className="flex items-center gap-2 text-xs text-zinc-500">
                    {r.paidUntil ? `Paid to ${shortDate(r.paidUntil)}` : "No paid-up date"}
                    <LicenceBadge status={r.licenceStatus} reminder={r.reminder} />
                  </span>
                </Link>
              ))
            )}
          </Card>
        </section>

        {overdue.length > 0 && (
          <section className="lg:col-span-2">
            <h2 className="text-sm font-semibold text-zinc-900">Overdue invoices</h2>
            <Card padded={false} className="mt-2 divide-y divide-zinc-100">
              {overdue.map((i) => (
                <Link key={i.id} href={`/hq/companies/${i.company.id}?tab=invoices`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                  <span className="text-sm text-zinc-900">
                    <span className="font-medium">{i.company.name}</span> <span className="text-zinc-500">{i.number}</span>
                  </span>
                  <span className="text-xs text-red-700">
                    {fmtMoney(i.totalPence)}, due {shortDate(i.dueOn)}
                  </span>
                </Link>
              ))}
            </Card>
          </section>
        )}

        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">Support</h2>
            <Link href="/hq/support" className="text-sm text-[var(--accent)]">
              All support
            </Link>
          </div>
          <Card padded={false} className="mt-2 divide-y divide-zinc-100">
            {openThreads.length === 0 ? (
              <p className="px-4 py-3 text-sm text-zinc-500">Nothing open.</p>
            ) : (
              openThreads.map((t) => (
                <Link key={t.id} href={`/hq/support/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                  <span className="min-w-0">
                    <span className={`block truncate text-sm ${!t.hqReadAt || t.hqReadAt < t.lastMessageAt ? "font-semibold text-zinc-900" : "text-zinc-700"}`}>{t.subject}</span>
                    <span className="block text-xs text-zinc-500">
                      {t.company.name} · {t.kind === "CHAT" ? "Chat" : "Request"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-zinc-400">{shortDate(t.lastMessageAt)}</span>
                </Link>
              ))
            )}
          </Card>
        </section>

        <section className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">Latest website enquiries</h2>
            <Link href="/hq/enquiries" className="text-sm text-[var(--accent)]">
              All enquiries
            </Link>
          </div>
          <Card padded={false} className="mt-2 divide-y divide-zinc-100">
            {enquiries.length === 0 ? (
              <p className="px-4 py-3 text-sm text-zinc-500">None yet.</p>
            ) : (
              enquiries.map((e) => (
                <Link key={e.id} href={`/hq/enquiries#${e.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                  <span className="text-sm text-zinc-900">
                    <span className="font-medium">{e.company}</span> <span className="text-zinc-500">{e.name}, {e.venues} venues</span>
                  </span>
                  <span className="text-xs text-zinc-400">{shortDate(e.createdAt)}</span>
                </Link>
              ))
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}
