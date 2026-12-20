import Link from "next/link";
import { requireHqSession } from "@/lib/hq/require-hq";
import { hqCompanyRows } from "@/lib/hq/companies";
import { pounds } from "@/lib/hq/licence";
import { Card } from "@/components/ui/card";
import { HqForm } from "../hq-form";
import { createCompany } from "../actions";
import { BUSINESS_TYPES, BUSINESS_TYPE_IDS } from "@/lib/business/business-type";
import { LicenceBadge } from "../licence-badge";

export const dynamic = "force-dynamic";

const field = "rounded-md border border-zinc-300 px-3 py-2 text-sm";
const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Every company, its licence and venues, and adding a new one with its first owner. */
export default async function HqCompanies() {
  await requireHqSession();
  const rows = await hqCompanyRows();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Companies</h1>
        <p className="mt-1 text-sm text-zinc-500">Open one for its licence, notes, support history and logins.</p>
      </div>
      <Card padded={false} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-zinc-100 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Company</th>
                <th className="px-4 py-2.5">Licence</th>
                <th className="px-4 py-2.5">Paid until</th>
                <th className="px-4 py-2.5">Venues</th>
                <th className="px-4 py-2.5 text-right">Per month</th>
                <th className="px-4 py-2.5 text-right">Support</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-zinc-50 last:border-0 hover:bg-[var(--accent-soft)]/40">
                  <td className="px-4 py-3">
                    <Link href={`/hq/companies/${r.id}`} className="font-medium text-zinc-900 hover:text-[var(--accent)] hover:underline">
                      {r.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <LicenceBadge status={r.licenceStatus} reminder={r.reminder} />
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{r.paidUntil ? shortDate(r.paidUntil) : "-"}</td>
                  <td className="px-4 py-3 text-zinc-600">
                    {r.activeVenues}
                    <span className="text-zinc-400"> ({r.liveVenues} live)</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-zinc-700">{r.monthly ? pounds(r.monthly) : "-"}</td>
                  <td className="px-4 py-3 text-right text-zinc-600">{r.openSupport || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">Add a company</h2>
        <p className="text-sm text-zinc-500">Makes the company and its first owner login. The owner signs in and adds their venues; Settings walks them through the rest.</p>
        <HqForm action={createCompany} submit="Add company">
          <div className="grid gap-3 sm:grid-cols-2">
            <input name="name" required placeholder="Company name, as guests see it" className={field} />
            <input name="slug" placeholder="Short name (optional, e.g. fox-and-hound)" className={field} />
            <input name="ownerName" required placeholder="Owner's name" className={field} />
            <input name="ownerEmail" type="email" required placeholder="Owner's email" className={field} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-zinc-800">What kind of business</legend>
            {BUSINESS_TYPE_IDS.map((t) => (
              <label key={t} className="flex items-start gap-2 text-sm text-zinc-700">
                <input type="radio" name="businessType" value={t} defaultChecked={t === "HOSPITALITY"} className="mt-0.5 h-4 w-4 border-zinc-300" />
                <span>
                  <span className="font-medium text-zinc-900">{BUSINESS_TYPES[t].label}</span>
                  <span className="block text-zinc-500">{BUSINESS_TYPES[t].blurb}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" name="trial" className="h-4 w-4 rounded border-zinc-300" /> Start on a trial
          </label>
        </HqForm>
      </Card>
    </div>
  );
}
