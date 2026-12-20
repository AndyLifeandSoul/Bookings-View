import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { Card } from "@/components/ui/card";
import { HqForm } from "../hq-form";
import { saveHqSettings } from "../actions";
import { saveInvoicePaymentText } from "../invoice-actions";
import { ChatSwitch } from "../chat-switch";
import { addHqMember, removeHqMember } from "../team-actions";
import { isRootHqEmail, rootHqEmails } from "@/lib/hq/is-hq-email";

export const dynamic = "force-dynamic";

/** Live chat, who support emails go to, invoices, and who can open HQ. */
export default async function HqSettingsPage() {
  const hq = await requireHqSession();
  const ownCompanyId = hq.viewingAs?.ownCompanyId ?? hq.companyId;
  const [settings, members, owners, roots] = await asSystem("hq", () =>
    Promise.all([
      prisma.hqSetting.findUnique({ where: { id: "hq" } }),
      prisma.hqMember.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.staffUser.findMany({ where: { companyId: ownCompanyId, role: "OWNER", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, totpEnabledAt: true } }),
      prisma.staffUser.findMany({ where: { email: { in: rootHqEmails() } }, select: { id: true, name: true, email: true, totpEnabledAt: true } }),
    ]),
  );
  const memberUsers = await asSystem("hq", () =>
    prisma.staffUser.findMany({ where: { id: { in: members.map((m) => m.staffUserId) } }, select: { id: true, name: true, email: true, totpEnabledAt: true, active: true } }),
  );
  const byId = new Map(memberUsers.map((u) => [u.id, u]));
  const memberIds = new Set(members.map((m) => m.staffUserId));
  const canAdd = owners.filter((o) => !memberIds.has(o.id) && !isRootHqEmail(o.email));
  const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">HQ settings</h1>
      </div>
      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">HQ team</h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            Who can open HQ. They see every company, its bookings and invoices, can view as an owner, and can add or remove people here. Each needs an owner login in your company with two-step sign-in on.
          </p>
        </div>
        <ul className="flex flex-col divide-y divide-zinc-100 rounded-xl border border-zinc-200">
          {roots.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <span>
                <span className="font-medium text-zinc-900">{u.name}</span> <span className="text-zinc-500">{u.email}</span>
                {!u.totpEnabledAt && <span className="ml-2 text-xs font-medium text-amber-700">Two-step not set up</span>}
              </span>
              <span className="text-xs text-zinc-500">Main login, set in Railway</span>
            </li>
          ))}
          {members.map((m) => {
            const u = byId.get(m.staffUserId);
            return (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium text-zinc-900">{u?.name ?? "Deleted login"}</span> <span className="text-zinc-500">{u?.email}</span>
                  {u && !u.totpEnabledAt && <span className="ml-2 text-xs font-medium text-amber-700">Two-step not set up yet</span>}
                  {u && !u.active && <span className="ml-2 text-xs font-medium text-red-700">Login turned off</span>}
                  <span className="block text-xs text-zinc-400">
                    Added by {m.addedBy}, {dateFmt.format(m.createdAt)}
                  </span>
                </span>
                <HqForm
                  action={removeHqMember}
                  hidden={{ staffUserId: m.staffUserId }}
                  submit={m.staffUserId === hq.staffUserId ? "Remove me" : "Remove"}
                  confirm={m.staffUserId === hq.staffUserId ? "Take yourself off the HQ team? You'll lose HQ straight away." : `Take ${u?.name ?? "them"} off the HQ team?`}
                  className="flex items-center gap-2"
                />
              </li>
            );
          })}
        </ul>
        {canAdd.length > 0 ? (
          <HqForm action={addHqMember} submit="Add to HQ" className="flex flex-col gap-3">
            <select name="staffUserId" required defaultValue="" className="w-fit rounded-md border border-zinc-300 px-3 py-2 text-sm">
              <option value="" disabled>
                Pick an owner login
              </option>
              {canAdd.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}, {o.email}
                </option>
              ))}
            </select>
          </HqForm>
        ) : null}
        <p className="text-xs text-zinc-500">
          Someone new? Give them an owner login first, in{" "}
          <a href={`/hq/companies/${ownCompanyId}?tab=logins`} className="font-medium text-[var(--accent)] underline">
            your company&apos;s Logins
          </a>
          , then add them here.
        </p>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">Live chat</h2>
        <p className="text-sm text-zinc-500">
          Venues can start a chat when you&apos;re online and it&apos;s Monday to Friday, 10:30am to 3:30pm. Any other time, what they send becomes a request in Support and is emailed to the addresses below.
        </p>
        <ChatSwitch online={settings?.chatOnline ?? false} />
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">Support emails</h2>
        <p className="text-sm text-zinc-500">New requests, and chat messages sent while nobody has Support open, are emailed here. Separate several with commas.</p>
        <HqForm action={saveHqSettings} submit="Save">
          <input name="supportEmails" defaultValue={settings?.supportEmails ?? "andy@appright.co.uk"} className="rounded-md border border-zinc-300 px-3 py-2 text-sm" />
        </HqForm>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">On every invoice</h2>
        <p className="text-sm text-zinc-500">How to pay: your bank details and payment terms. Printed under &quot;How to pay&quot; on every invoice PDF, including old ones when they&apos;re downloaded again.</p>
        <HqForm action={saveInvoicePaymentText} submit="Save">
          <textarea name="invoicePaymentText" rows={4} defaultValue={settings?.invoicePaymentText ?? ""} placeholder="Bank transfer to Appright Ltd, sort code ..., account ..., quoting the invoice number." className="rounded-md border border-zinc-300 px-3 py-2 text-sm" />
        </HqForm>
      </Card>
    </div>
  );
}
