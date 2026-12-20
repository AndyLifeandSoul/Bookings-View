import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { Card } from "@/components/ui/card";
import { HqForm } from "../hq-form";
import { deleteWebsiteEnquiry } from "../actions";

export const dynamic = "force-dynamic";

const dateTime = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Every "tell us about your venue" form from the bookmein.now homepage, newest first. */
export default async function HqEnquiries() {
  await requireHqSession();
  const rows = await asSystem("hq", () => prisma.websiteEnquiry.findMany({ orderBy: { createdAt: "desc" }, take: 200 }));
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Website enquiries</h1>
        <p className="mt-1 text-sm text-zinc-500">From the form on bookmein.now. Each one was also emailed to the team when it came in.</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">None yet.</p>
      ) : (
        rows.map((e) => (
          <div key={e.id} id={e.id} className="scroll-mt-24">
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-zinc-900">
                {e.company} <span className="font-normal text-zinc-500">· {e.venueType}, {e.venues} venues</span>
              </h2>
              <span className="flex items-center gap-3 text-xs text-zinc-400">
                {dateTime(e.createdAt)}
                <HqForm action={deleteWebsiteEnquiry} hidden={{ id: e.id }} submit="Delete" confirm={`Delete the enquiry from ${e.company}? This can't be undone.`} className="flex" />
              </span>
            </div>
            <p className="text-sm text-zinc-700">
              {e.name}, {e.role} ·{" "}
              <a href={`mailto:${e.email}`} className="text-[var(--accent)] underline">
                {e.email}
              </a>{" "}
              ·{" "}
              <a href={`tel:${e.phone.replace(/\s+/g, "")}`} className="text-[var(--accent)] underline">
                {e.phone}
              </a>
            </p>
            <p className="text-xs text-zinc-500">
              Uses {e.provider || "nothing yet"} · events: {e.runsEvents || "-"} · online payments: {e.takesPayments || "-"}
              {!e.emailedAt && " · team email didn't send"}
            </p>
            {e.message && <p className="whitespace-pre-wrap rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-700">{e.message}</p>}
          </Card>
          </div>
        ))
      )}
    </div>
  );
}
