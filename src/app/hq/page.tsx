import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { Card } from "@/components/ui/card";
import { HqForm } from "./hq-form";
import { addOwner, createCompany, resetLoginPassword, setCompanyEmail, turnOffLoginTwoStep } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "BookMeIn HQ" };

const field = "rounded-md border border-zinc-300 px-3 py-2 text-sm";
const GUEST_SITE = (process.env.CUSTOMER_APP_URL || "https://bookmein.now").replace(/\/+$/, "");

/**
 * BookMeIn HQ: every company on BookMeIn, its venues and its logins, and
 * adding a company with its first owner. The owner then sets the company
 * up from their own admin (venues from Settings, hours, class or booking
 * types, staff). Open only to HQ_ADMIN_EMAILS (see lib/hq/require-hq.ts).
 */
export default async function HqPage() {
  const session = await requireHqSession();
  // Only a company with its own Microsoft 365 set up can be moved onto it.
  const graphConfigured = !!(process.env.GRAPH_TENANT_ID && process.env.GRAPH_CLIENT_ID && process.env.GRAPH_CLIENT_SECRET);
  const companies = await asSystem("hq", () =>
    prisma.company.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        ownMicrosoft365: true,
        venues: { orderBy: { name: "asc" }, select: { id: true, name: true, slug: true, active: true, onlineBookingLive: true } },
        staffUsers: {
          orderBy: [{ role: "asc" }, { name: "asc" }],
          select: { id: true, name: true, email: true, role: true, active: true, totpEnabledAt: true },
        },
        _count: { select: { bookings: true } },
      },
    }),
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">BookMeIn HQ</h1>
        <Link href="/admin" className="text-sm text-zinc-500 underline decoration-dotted underline-offset-2">
          Back to {session.name}&apos;s admin
        </Link>
      </div>
      <p className="mt-1 text-sm text-zinc-500">
        Every company on BookMeIn. Add a company and its first owner here; the owner signs in and adds their venues from Settings.
      </p>

      <div className="mt-6 flex flex-col gap-5">
        {companies.map((c) => (
          <Card key={c.id} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-zinc-900">{c.name}</h2>
              <span className="text-xs text-zinc-500">
                {c.slug} · {c.venues.length} {c.venues.length === 1 ? "venue" : "venues"} · {c._count.bookings} bookings
              </span>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Venues</h3>
              {c.venues.length === 0 ? (
                <p className="mt-1 text-sm text-zinc-500">None yet. The owner adds them from Settings, Add venue.</p>
              ) : (
                <ul className="mt-1 flex flex-col gap-0.5 text-sm">
                  {c.venues.map((v) => (
                    <li key={v.id} className="text-zinc-800">
                      {v.name}{" "}
                      <a href={`${GUEST_SITE}/book/${v.slug}`} className="text-xs text-zinc-500 underline" target="_blank" rel="noreferrer">
                        /book/{v.slug}
                      </a>
                      <span className="ml-2 text-xs text-zinc-500">
                        {!v.active ? "paused" : v.onlineBookingLive ? "taking bookings" : "not live yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Email</h3>
              <p className="mt-1 text-sm text-zinc-800">
                {c.ownMicrosoft365
                  ? "Sent from each venue's own Microsoft 365 mailbox."
                  : "Sent by Book Me In (bookings@bookmein.now), replies relayed to the venue's inbox."}
              </p>
              {(c.ownMicrosoft365 || graphConfigured) && (
                <HqForm
                  action={setCompanyEmail}
                  hidden={{ companyId: c.id, ownMicrosoft365: c.ownMicrosoft365 ? "off" : "on" }}
                  submit={c.ownMicrosoft365 ? "Switch to Book Me In email" : "Switch back to own Microsoft 365"}
                  confirm={
                    c.ownMicrosoft365
                      ? `Send ${c.name}'s emails from bookings@bookmein.now from now on?`
                      : `Send ${c.name}'s emails from its own Microsoft 365 mailboxes again? Replies to emails already sent still come through Book Me In.`
                  }
                  className="mt-2 flex flex-col gap-1"
                />
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Logins</h3>
              <ul className="mt-1 flex flex-col gap-2">
                {c.staffUsers.map((u) => (
                  <li key={u.id} className="flex flex-col gap-1 rounded-md border border-zinc-100 px-3 py-2 text-sm">
                    <span className="text-zinc-800">
                      {u.name} <span className="text-zinc-500">{u.email}</span>
                      <span className="ml-2 text-xs text-zinc-500">
                        {u.role.toLowerCase()}
                        {!u.active && ", switched off"}
                        {u.totpEnabledAt ? ", two-step on" : ", two-step not set up"}
                      </span>
                    </span>
                    <div className="flex flex-wrap gap-4">
                      <HqForm action={resetLoginPassword} hidden={{ id: u.id }} submit="New password" confirm={`Give ${u.name} a new password? They'll be signed out everywhere.`} className="flex flex-col gap-1" />
                      {u.totpEnabledAt && (
                        <HqForm action={turnOffLoginTwoStep} hidden={{ id: u.id }} submit="Turn off two-step" confirm={`Turn off two-step sign-in for ${u.name}?`} className="flex flex-col gap-1" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <details>
              <summary className="cursor-pointer text-sm text-zinc-600 underline decoration-dotted underline-offset-2">Add an owner login</summary>
              <HqForm action={addOwner} hidden={{ companyId: c.id }} submit="Add owner" className="mt-3 flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <input name="name" required placeholder="Name" className={field} />
                  <input name="email" type="email" required placeholder="Email (one company per email)" className={field} />
                </div>
              </HqForm>
            </details>
          </Card>
        ))}

        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-zinc-900">Add a company</h2>
          <HqForm action={createCompany} submit="Add company">
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="name" required placeholder="Company name, as guests see it (e.g. DM Learning)" className={field} />
              <input name="slug" placeholder="Short name (optional, e.g. dm-learning)" className={field} />
              <input name="ownerName" required placeholder="Owner's name" className={field} />
              <input name="ownerEmail" type="email" required placeholder="Owner's email" className={field} />
            </div>
          </HqForm>
        </Card>
      </div>
    </div>
  );
}
