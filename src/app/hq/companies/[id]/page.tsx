import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, ExternalLink, Eye } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { venueReadiness } from "@/lib/admin/readiness";
import { paymentConnection } from "@/lib/admin/payment-connection";
import { checkConnectionTest } from "@/lib/payments/remote-connect";
import { LICENCE_LABEL, LICENCE_STATUSES, monthlyPence, ownerReminder, pounds } from "@/lib/hq/licence";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { HqForm } from "../../hq-form";
import { LicenceBadge } from "../../licence-badge";
import { TestPaymentButton } from "./test-payment-button";
import { InvoicesTab } from "./invoices-tab";
import { addCompanyNote, addOwner, deleteCompanyNote, resetLoginPassword, saveLicence, setBusinessType, setCompanyEmail, startViewAs, toggleNotePin, turnOffLoginTwoStep } from "../../actions";
import { checkVenuePaymentTest, connectVenuePayments, saveLegalName, setVenueLaunched } from "../../payment-actions";
import { BUSINESS_TYPES, BUSINESS_TYPE_IDS, businessInfo } from "@/lib/business/business-type";

export const dynamic = "force-dynamic";

const field = "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const GUEST_SITE = (process.env.CUSTOMER_APP_URL || "https://bookmein.now").replace(/\/+$/, "");
const TABS = [
  ["venues", "Venues and go live"],
  ["licence", "Licence"],
  ["invoices", "Invoices"],
  ["payments", "Payments"],
  ["notes", "Notes"],
  ["support", "Support"],
  ["logins", "Logins"],
  ["email", "Email"],
] as const;
type Tab = (typeof TABS)[number][0];

const dateInput = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const longDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const dateTime = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** One company in HQ: its venues and go-live, licence, payment setup, notes, support history, logins and email. */
export default async function HqCompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; test?: string }> }) {
  await requireHqSession();
  const { id } = await params;
  const { tab: rawTab, test } = await searchParams;
  const tab: Tab = (TABS.find(([k]) => k === rawTab)?.[0] ?? "venues") as Tab;

  const company = await asSystem("hq", () =>
    prisma.company.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        ownMicrosoft365: true,
        businessType: true,
        licenceStatus: true,
        pricePerVenuePence: true,
        venuesBilled: true,
        licenceStartsOn: true,
        paidUntil: true,
        billingName: true,
        billingEmail: true,
        venues: {
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            slug: true,
            active: true,
            legalEntityName: true,
            paymentAccount: { select: { code: true, providerEnv: true, connectedAt: true, connectedBy: true, testIntentId: true, testPassedAt: true } },
          },
        },
        staffUsers: { orderBy: [{ role: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, role: true, active: true, totpEnabledAt: true, lastLoginAt: true } },
        notes: { orderBy: [{ pinned: "desc" }, { createdAt: "desc" }] },
        supportThreads: { orderBy: { lastMessageAt: "desc" }, take: 30, select: { id: true, subject: true, status: true, kind: true, topic: true, requesterName: true, lastMessageAt: true } },
        _count: { select: { bookings: true } },
      },
    }),
  );
  if (!company) notFound();

  // Back from paying a £1 test: check it straight away.
  const tested = test ? company.venues.find((v) => v.id === test) : null;
  if (tested?.paymentAccount?.testIntentId && !tested.paymentAccount.testPassedAt) {
    await checkConnectionTest(tested.paymentAccount.code);
    const fresh = await asSystem("hq", () => prisma.paymentAccount.findUnique({ where: { code: tested.paymentAccount!.code }, select: { testPassedAt: true } }));
    tested.paymentAccount.testPassedAt = fresh?.testPassedAt ?? null;
  }

  const activeVenues = company.venues.filter((v) => v.active).length;
  const reminder = ownerReminder(company, new Date());
  const graphConfigured = !!(process.env.GRAPH_TENANT_ID && process.env.GRAPH_CLIENT_ID && process.env.GRAPH_CLIENT_SECRET);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/hq/companies" className="text-sm text-zinc-500 hover:text-zinc-800">
            Companies
          </Link>
          <h1 className="mt-1 flex items-center gap-3 text-2xl font-semibold tracking-tight text-zinc-900">
            {company.name}
            <LicenceBadge status={company.licenceStatus} reminder={reminder} />
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {businessInfo(company.businessType).label} · {activeVenues} {activeVenues === 1 ? "venue" : "venues"} · {company._count.bookings} bookings · customer since {longDate(company.createdAt)}
            {monthlyPence(company, activeVenues) > 0 && ` · ${pounds(monthlyPence(company, activeVenues))} a month`}
          </p>
        </div>
        <form action={startViewAs}>
          <input type="hidden" name="companyId" value={company.id} />
          <button type="submit" className={buttonStyles("secondary", "sm")}>
            <Eye className="h-3.5 w-3.5" strokeWidth={2.25} />
            View as owner
          </button>
        </form>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-zinc-200">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            href={`/hq/companies/${company.id}?tab=${key}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${key === tab ? "border-[var(--accent)] text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}
          >
            {label}
            {key === "support" && company.supportThreads.some((t) => t.status === "OPEN") && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-[var(--accent)]" />}
          </Link>
        ))}
      </nav>

      {tab === "venues" && (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">What kind of business</h2>
              <p className="mt-0.5 text-sm text-zinc-500">Decides what they see. Changing it hides or shows parts of the app and deletes nothing.</p>
            </div>
            <HqForm action={setBusinessType} hidden={{ companyId: company.id }} submit="Save">
              <div className="grid gap-2 sm:grid-cols-3">
                {BUSINESS_TYPE_IDS.map((t) => (
                  <label key={t} className="flex items-start gap-2 rounded-lg border border-zinc-200 p-3 text-sm text-zinc-700 has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent-soft)]">
                    <input type="radio" name="businessType" value={t} defaultChecked={t === company.businessType} className="mt-0.5 h-4 w-4 border-zinc-300" />
                    <span>
                      <span className="font-medium text-zinc-900">{BUSINESS_TYPES[t].label}</span>
                      <span className="block text-zinc-500">{BUSINESS_TYPES[t].blurb}</span>
                    </span>
                  </label>
                ))}
              </div>
            </HqForm>
          </Card>
          {company.venues.length === 0 && <p className="text-sm text-zinc-500">No venues yet. The owner adds them from Settings, Venues.</p>}
          {await Promise.all(
            company.venues.map(async (v) => {
              const r = await venueReadiness(v.id);
              const left = r.items.filter((i) => i.required && !i.done).length;
              return (
                <Card key={v.id} className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-zinc-900">{v.name}</h2>
                      <a href={`${GUEST_SITE}/book/${v.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-zinc-500 underline">
                        /book/{v.slug} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      {!v.active ? (
                        <Badge variant="neutral">Closed down</Badge>
                      ) : r.live ? (
                        <Badge variant="success">Taking bookings</Badge>
                      ) : r.paused ? (
                        <Badge variant="warning">Paused by venue</Badge>
                      ) : (
                        <Badge variant={left ? "neutral" : "info"}>{left ? `${left} to set up` : "Ready to go live"}</Badge>
                      )}
                    </div>
                  </div>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {r.items.map((i) => (
                      <li key={i.key} className="flex items-start gap-2 text-sm">
                        {i.done ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2} />
                        ) : (
                          <Circle className={`mt-0.5 h-4 w-4 shrink-0 ${i.required ? "text-amber-500" : "text-zinc-300"}`} strokeWidth={2} />
                        )}
                        <span className={i.done ? "text-zinc-700" : "text-zinc-900"}>
                          {i.label}
                          {!i.required && <span className="ml-1 text-xs text-zinc-400">recommended</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {v.active && (
                    <div className="border-t border-zinc-100 pt-3">
                      {r.launched ? (
                        <HqForm
                          action={setVenueLaunched}
                          hidden={{ venueId: v.id, launch: "off" }}
                          submit="Take offline"
                          confirm={`Stop ${v.name} taking online bookings? Existing bookings are kept, and it will need switching on here again.`}
                          className="flex flex-col gap-1"
                        />
                      ) : (
                        <HqForm
                          action={setVenueLaunched}
                          hidden={{ venueId: v.id, launch: "on" }}
                          submit={left ? `Switch on anyway (${left} not done)` : "Switch on for online bookings"}
                          confirm={left ? `${v.name} still has ${left} essential steps not done. Switch it on anyway?` : `Switch ${v.name} on for online bookings?`}
                          className="flex flex-col gap-1"
                        />
                      )}
                    </div>
                  )}
                </Card>
              );
            }),
          )}
        </div>
      )}

      {tab === "licence" && (
        <Card>
          <HqForm action={saveLicence} hidden={{ companyId: company.id }} submit="Save licence">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Status</span>
                <select name="licenceStatus" defaultValue={company.licenceStatus} className={field}>
                  {LICENCE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {LICENCE_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Price per venue per month (£)</span>
                <input name="pricePounds" type="number" step="0.01" min={0} defaultValue={(company.pricePerVenuePence / 100).toFixed(2)} className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Venues billed</span>
                <input name="venuesBilled" type="number" min={0} defaultValue={company.venuesBilled ?? ""} placeholder={`Every active venue (${activeVenues})`} className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Started</span>
                <input name="licenceStartsOn" type="date" defaultValue={dateInput(company.licenceStartsOn)} className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Paid up to</span>
                <input name="paidUntil" type="date" defaultValue={dateInput(company.paidUntil)} className={field} />
                <span className="text-xs text-zinc-500">Owners get a reminder 14 days before, and after it passes. Bookings never stop.</span>
              </label>
              <div />
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Billing contact</span>
                <input name="billingName" defaultValue={company.billingName ?? ""} className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-zinc-800">Billing email</span>
                <input name="billingEmail" type="email" defaultValue={company.billingEmail ?? ""} className={field} />
              </label>
            </div>
          </HqForm>
        </Card>
      )}

      {tab === "invoices" && (
        <InvoicesTab
          company={{ id: company.id, name: company.name, billingName: company.billingName, billingEmail: company.billingEmail, paidUntil: company.paidUntil, pricePerVenuePence: company.pricePerVenuePence, venuesBilled: company.venuesBilled, activeVenues }}
        />
      )}

      {tab === "payments" && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-zinc-500">
            Venue logins never see or enter payment keys. Connect a venue here with its Dojo secret key, or set DOJO_API_KEY_&lt;code&gt; and DOJO_WEBHOOK_SECRET_&lt;code&gt; on the guest site in Railway. Keys connected here win over the variables.
          </p>
          {await Promise.all(
            company.venues.map(async (v) => {
              const state = await paymentConnection(v.id);
              const a = v.paymentAccount;
              return (
                <Card key={v.id} className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-zinc-900">{v.name}</h2>
                    <span className="flex items-center gap-2 text-xs text-zinc-500">
                      {a && <code className="rounded bg-zinc-100 px-1.5 py-0.5">{a.code}</code>}
                      {state.kind === "connected" ? (
                        <Badge variant={state.live ? "success" : "warning"}>{state.live ? "Connected, live" : "Connected, test key"}</Badge>
                      ) : state.kind === "managed" ? (
                        <Badge variant="success">Railway variables</Badge>
                      ) : (
                        <Badge variant="neutral">Not set up</Badge>
                      )}
                    </span>
                  </div>
                  {a?.connectedAt && (
                    <p className="text-sm text-zinc-500">
                      Connected {dateTime(a.connectedAt)}
                      {a.connectedBy ? ` by ${a.connectedBy}` : ""}.
                    </p>
                  )}
                  <HqForm action={saveLegalName} hidden={{ venueId: v.id }} submit="Save" className="flex flex-col gap-2">
                    <label className="flex flex-col gap-1.5 text-sm">
                      <span className="font-medium text-zinc-800">Registered company name, as on the payment contract</span>
                      <input name="legalEntityName" defaultValue={v.legalEntityName ?? ""} className={`${field} max-w-md`} />
                    </label>
                  </HqForm>
                  <HqForm action={connectVenuePayments} hidden={{ venueId: v.id }} submit={state.kind === "none" ? "Connect" : "Replace key"} className="flex flex-col gap-2">
                    <label className="flex flex-col gap-1.5 text-sm">
                      <span className="font-medium text-zinc-800">Dojo secret key</span>
                      <input name="apiKey" type="password" autoComplete="off" spellCheck={false} placeholder="sk_prod_..." className={`${field} max-w-md font-mono`} />
                      <span className="text-xs text-zinc-500">Checked with Dojo, payment updates set up, then kept encrypted on the guest site. It can&apos;t be read back.</span>
                    </label>
                  </HqForm>
                  {a && state.kind !== "none" && (
                    <div className="flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-3 text-sm">
                      {a.testPassedAt ? (
                        <span className="flex items-center gap-1.5 text-emerald-800">
                          <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} /> £1 test paid and refunded {dateTime(a.testPassedAt)}
                        </span>
                      ) : a.testIntentId ? (
                        <>
                          <span className="text-zinc-600">Waiting for the £1 test.</span>
                          <HqForm action={checkVenuePaymentTest} hidden={{ venueId: v.id }} submit="Check again" className="flex flex-col gap-1" />
                        </>
                      ) : (
                        <span className="text-zinc-600">Pay £1 with your own card to prove money arrives. Refunded straight away.</span>
                      )}
                      <TestPaymentButton venueId={v.id} label={a.testPassedAt || a.testIntentId ? "Run the test again" : "Run a £1 test"} />
                    </div>
                  )}
                </Card>
              );
            }),
          )}
        </div>
      )}

      {tab === "notes" && (
        <div className="flex flex-col gap-4">
          <Card>
            <HqForm action={addCompanyNote} hidden={{ companyId: company.id }} submit="Add note">
              <textarea name="body" rows={3} required placeholder="What happened, what was agreed, what to remember next time" className={field} />
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" name="pinned" className="h-4 w-4 rounded border-zinc-300" /> Pin to the top
              </label>
            </HqForm>
          </Card>
          {company.notes.length === 0 ? (
            <p className="text-sm text-zinc-500">No notes yet.</p>
          ) : (
            company.notes.map((n) => (
              <Card key={n.id} className={`flex flex-col gap-2 ${n.pinned ? "border-amber-200 bg-amber-50/40" : ""}`}>
                <p className="whitespace-pre-wrap text-sm text-zinc-800">{n.body}</p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500">
                  <span>
                    {n.pinned && "Pinned · "}
                    {n.authorName}, {dateTime(n.createdAt)}
                  </span>
                  <HqForm action={toggleNotePin} hidden={{ id: n.id }} submit={n.pinned ? "Unpin" : "Pin"} className="flex" />
                  <HqForm action={deleteCompanyNote} hidden={{ id: n.id }} submit="Delete" confirm="Delete this note?" className="flex" />
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "support" && (
        <Card padded={false} className="divide-y divide-zinc-100">
          {company.supportThreads.length === 0 ? (
            <p className="px-4 py-3 text-sm text-zinc-500">No support conversations yet.</p>
          ) : (
            company.supportThreads.map((t) => (
              <Link key={t.id} href={`/hq/support/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-zinc-900">{t.subject}</span>
                  <span className="block text-xs text-zinc-500">
                    {t.requesterName} · {t.kind === "CHAT" ? "Chat" : "Request"}
                  </span>
                </span>
                <span className="flex items-center gap-2 text-xs text-zinc-400">
                  {dateTime(t.lastMessageAt)}
                  <Badge variant={t.status === "OPEN" ? "accent" : t.status === "WAITING" ? "warning" : "neutral"}>
                    {t.status === "OPEN" ? "Open" : t.status === "WAITING" ? "Waiting on venue" : "Resolved"}
                  </Badge>
                </span>
              </Link>
            ))
          )}
        </Card>
      )}

      {tab === "logins" && (
        <div className="flex flex-col gap-4">
          <Card padded={false} className="divide-y divide-zinc-100">
            {company.staffUsers.map((u) => (
              <div key={u.id} className="flex flex-col gap-1.5 px-4 py-3 text-sm">
                <span className="text-zinc-800">
                  <span className="font-medium">{u.name}</span> <span className="text-zinc-500">{u.email}</span>
                  <span className="ml-2 text-xs text-zinc-500">
                    {u.role.toLowerCase()}
                    {!u.active && ", switched off"}
                    {u.totpEnabledAt ? ", two-step on" : ", two-step not set up"}
                    {u.lastLoginAt ? `, last in ${dateTime(u.lastLoginAt)}` : ", never signed in"}
                  </span>
                </span>
                <div className="flex flex-wrap gap-4">
                  <HqForm action={resetLoginPassword} hidden={{ id: u.id }} submit="New password" confirm={`Give ${u.name} a new password? They'll be signed out everywhere.`} className="flex flex-col gap-1" />
                  {u.totpEnabledAt && <HqForm action={turnOffLoginTwoStep} hidden={{ id: u.id }} submit="Turn off two-step" confirm={`Turn off two-step sign-in for ${u.name}?`} className="flex flex-col gap-1" />}
                </div>
              </div>
            ))}
          </Card>
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-zinc-900">Add an owner login</h2>
            <HqForm action={addOwner} hidden={{ companyId: company.id }} submit="Add owner">
              <div className="grid gap-3 sm:grid-cols-2">
                <input name="name" required placeholder="Name" className={field} />
                <input name="email" type="email" required placeholder="Email (one company per email)" className={field} />
              </div>
            </HqForm>
          </Card>
        </div>
      )}

      {tab === "email" && (
        <Card className="flex flex-col gap-2">
          <p className="text-sm text-zinc-800">
            {company.ownMicrosoft365 ? "Sent from each venue's own Microsoft 365 mailbox." : "Sent by Book Me In (bookings@bookmein.now), replies relayed to the venue's inbox."}
          </p>
          {(company.ownMicrosoft365 || graphConfigured) && (
            <HqForm
              action={setCompanyEmail}
              hidden={{ companyId: company.id, ownMicrosoft365: company.ownMicrosoft365 ? "off" : "on" }}
              submit={company.ownMicrosoft365 ? "Switch to Book Me In email" : "Switch back to own Microsoft 365"}
              confirm={company.ownMicrosoft365 ? `Send ${company.name}'s emails from bookings@bookmein.now from now on?` : `Send ${company.name}'s emails from its own Microsoft 365 mailboxes again?`}
              className="flex flex-col gap-1"
            />
          )}
        </Card>
      )}
    </div>
  );
}
