import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { sendViaSes } from "@/lib/email/ses";
import { staffAppUrl } from "@/lib/app-url";
import { renderInvoicePdf } from "./pdf";
import { fmtDate, fmtMoney, type InvoiceLine } from "./invoice";

/** The PDF for one invoice, as it stands now (a paid one says PAID). */
export async function invoicePdf(id: string): Promise<{ bytes: Uint8Array; number: string } | null> {
  return asSystem("invoice", async () => {
    const inv = await prisma.invoice.findUnique({ where: { id }, include: { company: { select: { name: true } } } });
    if (!inv) return null;
    const settings = await prisma.hqSetting.findUnique({ where: { id: "hq" }, select: { invoicePaymentText: true } });
    const bytes = await renderInvoicePdf({
      number: inv.number,
      issuedOn: inv.issuedOn,
      dueOn: inv.dueOn,
      periodStart: inv.periodStart,
      periodEnd: inv.periodEnd,
      companyName: inv.company.name,
      billingName: inv.billingName,
      billingEmail: inv.billingEmail,
      lines: inv.lines as unknown as InvoiceLine[],
      totalPence: inv.totalPence,
      notes: inv.notes,
      paymentText: settings?.invoicePaymentText ?? null,
      paid: inv.status === "PAID",
    });
    return { bytes, number: inv.number };
  });
}

/** Emails an invoice to the company's billing contact, PDF attached, and records when. */
export async function emailInvoice(id: string): Promise<{ ok: true; to: string } | { ok: false; error: string }> {
  const inv = await asSystem("invoice", () => prisma.invoice.findUnique({ where: { id }, include: { company: { select: { name: true } } } }));
  if (!inv) return { ok: false, error: "That invoice no longer exists." };
  if (!inv.billingEmail) return { ok: false, error: "The company has no billing email. Add one on its Licence tab." };
  const pdf = await invoicePdf(id);
  if (!pdf) return { ok: false, error: "Couldn't make the PDF." };
  const first = (inv.billingName ?? "").split(" ")[0] || "there";
  const text = [
    `Hi ${first},`,
    "",
    `Please find attached invoice ${inv.number} for Book Me In, ${fmtDate(inv.periodStart)} to ${fmtDate(inv.periodEnd)}.`,
    "",
    `Amount: ${fmtMoney(inv.totalPence)}`,
    `Due: ${fmtDate(inv.dueOn)}`,
    "",
    `You can also find your invoices in Book Me In under Settings, Plan and support: ${staffAppUrl()}/admin/settings/plan`,
    "",
    "Thank you,",
    "Book Me In (Appright Ltd)",
  ].join("\n");
  const res = await sendViaSes({
    fromName: "Book Me In",
    fromAddress: "accounts@bookmein.now",
    to: inv.billingEmail,
    replyTo: "hello@appright.co.uk",
    subject: `Invoice ${inv.number} from Book Me In`,
    text,
    attachments: [{ fileName: `${inv.number}.pdf`, contentType: "application/pdf", content: pdf.bytes }],
  });
  if (!res.ok) return { ok: false, error: res.error ?? "The email didn't send." };
  await asSystem("invoice", () => prisma.invoice.update({ where: { id }, data: { sentAt: new Date() } }));
  return { ok: true, to: inv.billingEmail };
}
