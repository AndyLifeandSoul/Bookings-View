import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const dateTime = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** What HQ logins have done, newest first: companies added, licences, passwords, payments, views as owner. */
export default async function HqActivity() {
  await requireHqSession();
  const [events, companies] = await asSystem("hq", () =>
    Promise.all([prisma.hqEvent.findMany({ orderBy: { createdAt: "desc" }, take: 300 }), prisma.company.findMany({ select: { id: true, name: true } })]),
  );
  const name = new Map(companies.map((c) => [c.id, c.name]));
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Activity</h1>
        <p className="mt-1 text-sm text-zinc-500">Everything done from HQ, including every time a company was viewed as its owner.</p>
      </div>
      <Card padded={false} className="overflow-hidden">
        {events.length === 0 ? (
          <p className="px-4 py-3 text-sm text-zinc-500">Nothing yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-zinc-50 last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-zinc-400">{dateTime(e.createdAt)}</td>
                  <td className="px-4 py-2.5 text-zinc-900">{e.action}</td>
                  <td className="px-4 py-2.5 text-zinc-600">
                    {e.companyId && (
                      <Link href={`/hq/companies/${e.companyId}`} className="hover:underline">
                        {name.get(e.companyId) ?? "Removed company"}
                      </Link>
                    )}
                    {e.detail && <span className="text-zinc-500">{e.companyId ? " · " : ""}{e.detail}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400">{e.actorEmail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
