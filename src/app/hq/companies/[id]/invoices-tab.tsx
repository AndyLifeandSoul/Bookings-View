import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DEFAULT_DUE_DAYS, addDays, fmtDate, fmtMoney, invoiceStatusLabel, nextPeriod, utcDay } from "@/lib/invoices/invoice";
import { HqForm } from "../../hq-form";
import { createInvoice, markInvoicePaid, resendInvoice, voidInvoice } from "../../invoice-actions";

const field = "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const VARIANT: Record<string, "success" | "danger" | "neutral" | "info"> = { Paid: "success", Overdue: "danger", Cancelled: "neutral", Sent: "info" };

/** A company's invoices, and making the next one (prefilled from its licence). */
export async function InvoicesTab({
  company,
}: {
  company: { id: string; name: string; billingName: string | null; billingEmail: string | null; paidUntil: Date | null; pricePerVenuePence: number; venuesBilled: number | null; activeVenues: number };
}) {
  const invoices = await asSystem("hq", () => prisma.invoice.findMany({ where: { companyId: company.id }, orderBy: { issuedOn: "desc" } }));
  const today = utcDay(new Date());
  const period = nextPeriod(company.paidUntil, today);
  const venues = company.venuesBilled ?? company.activeVenues;

  return (
    <div className="flex flex-col gap-5">
      <Card padded={false} className="overflow-hidden">
        {invoices.length === 0 ? (
          <p className="px-4 py-3 text-sm text-zinc-500">No invoices yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-100 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Invoice</th>
                <th className="px-4 py-2.5">Period</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => {
                const label = invoiceStatusLabel(inv.status, inv.dueOn, today);
                return (
                  <tr key={inv.id} className="border-b border-zinc-50 align-top last:border-0">
                    <td className="px-4 py-3">
                      <a href={`/api/invoices/${inv.id}`} target="_blank" rel="noreferrer" className="font-medium text-zinc-900 hover:text-[var(--accent)] hover:underline">
                        {inv.number}
                      </a>
                      <div className="text-xs text-zinc-500">
                        {fmtDate(inv.issuedOn)}
                        {inv.sentAt ? `, emailed to ${inv.billingEmail}` : ", not emailed"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {fmtDate(inv.periodStart)} to {fmtDate(inv.periodEnd)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-zinc-800">{fmtMoney(inv.totalPence)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={VARIANT[label] ?? "neutral"}>{label}</Badge>
                      <div className="mt-1 text-xs text-zinc-500">{inv.status === "PAID" && inv.paidOn ? `Paid ${fmtDate(inv.paidOn)}` : inv.status === "SENT" ? `Due ${fmtDate(inv.dueOn)}` : ""}</div>
                    </td>
                    <td className="px-4 py-3">
                      {inv.status === "SENT" && (
                        <div className="flex flex-col items-end gap-2">
                          <HqForm action={markInvoicePaid} hidden={{ id: inv.id }} submit="Mark paid" className="flex flex-col items-end gap-1">
                            <input type="date" name="paidOn" defaultValue={iso(today)} className="rounded-md border border-zinc-300 px-2 py-1 text-xs" />
                          </HqForm>
                          <HqForm action={resendInvoice} hidden={{ id: inv.id }} submit={inv.sentAt ? "Email again" : "Email it"} className="flex flex-col items-end gap-1" />
                          <HqForm action={voidInvoice} hidden={{ id: inv.id }} submit="Cancel" confirm={`Cancel ${inv.number}? It keeps its number but isn't owed.`} className="flex flex-col items-end gap-1" />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-zinc-900">New invoice</h2>
        <p className="mt-0.5 text-sm text-zinc-500">
          Filled in from the licence: the next month after what&apos;s paid. Goes to {company.billingName ?? "the billing contact"}
          {company.billingEmail ? ` (${company.billingEmail})` : ", but there's no billing email yet: add one on the Licence tab"}.
        </p>
        <HqForm action={createInvoice} hidden={{ companyId: company.id }} submit="Make invoice" className="mt-4 flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["periodStart", "Period from", iso(period.start)],
              ["periodEnd", "Period to", iso(period.end)],
              ["issuedOn", "Invoice date", iso(today)],
              ["dueOn", "Due", iso(addDays(today, DEFAULT_DUE_DAYS))],
            ].map(([name, label, value]) => (
              <label key={name} className="flex flex-col gap-1 text-sm">
                <span className="font-medium text-zinc-800">{label}</span>
                <input type="date" name={name} defaultValue={value} required className={field} />
              </label>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-[1fr_5rem_7rem] gap-2 text-xs font-medium text-zinc-500">
              <span>Description</span>
              <span>Qty</span>
              <span>Price (£)</span>
            </div>
            {[1, 2, 3].map((i) => (
              <div key={i} className="grid grid-cols-[1fr_5rem_7rem] gap-2">
                <input name={`desc${i}`} defaultValue={i === 1 ? "Book Me In, per venue per month" : ""} placeholder={i === 1 ? "" : "Optional extra line, like set-up"} className={field} />
                <input name={`qty${i}`} type="number" step="any" min={0} defaultValue={i === 1 ? venues : ""} className={field} />
                <input name={`price${i}`} type="number" step="0.01" defaultValue={i === 1 ? (company.pricePerVenuePence / 100).toFixed(2) : ""} className={field} />
              </div>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-zinc-800">Note on the invoice (optional)</span>
            <input name="notes" className={field} />
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" name="send" defaultChecked={!!company.billingEmail} disabled={!company.billingEmail} className="h-4 w-4 rounded border-zinc-300" />
            Email it with the PDF now
          </label>
        </HqForm>
      </Card>
    </div>
  );
}
