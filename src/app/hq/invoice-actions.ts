"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { hqLog } from "@/lib/hq/log";
import { emailInvoice } from "@/lib/invoices/send";
import { fmtMoney, invoiceTotal, nextInvoiceNumber, utcDay, type InvoiceLine } from "@/lib/invoices/invoice";
import type { HqResult } from "./actions";

const day = (v: FormDataEntryValue | null): Date | null => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00.000Z`) : null;
};

/** Up to three lines from the form: description, quantity, price in pounds. */
function linesFrom(formData: FormData): InvoiceLine[] | { error: string } {
  const lines: InvoiceLine[] = [];
  for (const i of [1, 2, 3]) {
    const description = String(formData.get(`desc${i}`) ?? "").trim().slice(0, 200);
    const qtyRaw = String(formData.get(`qty${i}`) ?? "").trim();
    const priceRaw = String(formData.get(`price${i}`) ?? "").trim();
    if (!description && !qtyRaw && !priceRaw) continue;
    const quantity = Number(qtyRaw || "1");
    const unitPence = Math.round(Number(priceRaw) * 100);
    if (!description) return { error: `Line ${i} needs a description.` };
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000) return { error: `Line ${i}: the quantity doesn't look right.` };
    if (!Number.isFinite(unitPence) || Math.abs(unitPence) > 100_000_00) return { error: `Line ${i}: the price doesn't look right.` };
    lines.push({ description, quantity, unitPence });
  }
  return lines.length ? lines : { error: "Add at least one line." };
}

/** Makes the next numbered invoice for a company and, if asked, emails it with the PDF. */
export async function createInvoice(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const companyId = String(formData.get("companyId") ?? "");
  const periodStart = day(formData.get("periodStart"));
  const periodEnd = day(formData.get("periodEnd"));
  const issuedOn = day(formData.get("issuedOn")) ?? utcDay(new Date());
  const dueOn = day(formData.get("dueOn"));
  if (!periodStart || !periodEnd || periodEnd < periodStart) return { error: "Check the period dates." };
  if (!dueOn || dueOn < issuedOn) return { error: "The due date should be on or after the invoice date." };
  const lines = linesFrom(formData);
  if ("error" in lines) return lines;
  const totalPence = invoiceTotal(lines);
  if (totalPence <= 0) return { error: "The total should be more than £0." };

  const company = await asSystem("hq", () => prisma.company.findUnique({ where: { id: companyId }, select: { name: true, billingName: true, billingEmail: true } }));
  if (!company) return { error: "That company no longer exists." };

  // Numbers run on across every company; retry if two are made at once.
  let invoice: { id: string; number: string } | null = null;
  for (let attempt = 0; attempt < 5 && !invoice; attempt++) {
    const last = await asSystem("hq", () => prisma.invoice.findFirst({ orderBy: { number: "desc" }, select: { number: true } }));
    try {
      invoice = await asSystem("hq", () =>
        prisma.invoice.create({
          data: {
            companyId,
            number: nextInvoiceNumber(last?.number ?? null),
            issuedOn,
            dueOn,
            periodStart,
            periodEnd,
            lines: lines as unknown as object,
            totalPence,
            billingName: company.billingName,
            billingEmail: company.billingEmail,
            notes: String(formData.get("notes") ?? "").trim().slice(0, 1000) || null,
            createdBy: hq.name,
          },
          select: { id: true, number: true },
        }),
      );
    } catch (e) {
      if (attempt === 4) throw e;
    }
  }
  if (!invoice) return { error: "Couldn't number the invoice. Try again." };
  await hqLog(hq.email, "Made invoice", companyId, `${invoice.number}, ${fmtMoney(totalPence)}`);

  let sent = "";
  if (formData.get("send") === "on") {
    const res = await emailInvoice(invoice.id);
    if (!res.ok) {
      revalidatePath(`/hq/companies/${companyId}`);
      return { error: `${invoice.number} was made but not emailed: ${res.error}` };
    }
    await hqLog(hq.email, "Emailed invoice", companyId, `${invoice.number} to ${res.to}`);
    sent = ` and emailed to ${res.to}`;
  }
  revalidatePath(`/hq/companies/${companyId}`);
  revalidatePath("/hq");
  return { done: `${invoice.number} made${sent}.` };
}

export async function resendInvoice(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("id") ?? "");
  const res = await emailInvoice(id);
  if (!res.ok) return { error: res.error };
  const inv = await asSystem("hq", () => prisma.invoice.findUnique({ where: { id }, select: { number: true, companyId: true } }));
  await hqLog(hq.email, "Emailed invoice", inv?.companyId, `${inv?.number} to ${res.to}`);
  revalidatePath(`/hq/companies/${inv?.companyId}`);
  return { done: `Sent to ${res.to}.` };
}

/**
 * Paid: records the date, and moves the company's "paid up to" to the end
 * of the invoiced period (never backwards). A lapsed licence becomes active.
 */
export async function markInvoicePaid(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("id") ?? "");
  const paidOn = day(formData.get("paidOn")) ?? utcDay(new Date());
  return asSystem("hq", async (): Promise<HqResult> => {
    const inv = await prisma.invoice.findUnique({ where: { id }, include: { company: { select: { paidUntil: true, licenceStatus: true } } } });
    if (!inv) return { error: "That invoice no longer exists." };
    if (inv.status === "VOID") return { error: "That invoice was cancelled." };
    const paidUntil = !inv.company.paidUntil || inv.company.paidUntil < inv.periodEnd ? inv.periodEnd : inv.company.paidUntil;
    await prisma.$transaction([
      prisma.invoice.update({ where: { id }, data: { status: "PAID", paidOn } }),
      prisma.company.update({
        where: { id: inv.companyId },
        data: { paidUntil, ...(inv.company.licenceStatus === "LAPSED" || inv.company.licenceStatus === "TRIAL" ? { licenceStatus: "ACTIVE" } : {}) },
      }),
    ]);
    await hqLog(hq.email, "Invoice paid", inv.companyId, `${inv.number}, paid up to ${paidUntil.toISOString().slice(0, 10)}`);
    revalidatePath(`/hq/companies/${inv.companyId}`);
    revalidatePath("/hq", "layout");
    return { done: `${inv.number} paid. Paid up to moved on.` };
  });
}

/** Cancels an invoice sent by mistake. It keeps its number, so the sequence has no gaps. */
export async function voidInvoice(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const id = String(formData.get("id") ?? "");
  return asSystem("hq", async (): Promise<HqResult> => {
    const inv = await prisma.invoice.findUnique({ where: { id }, select: { number: true, companyId: true, status: true } });
    if (!inv) return { error: "That invoice no longer exists." };
    if (inv.status === "PAID") return { error: "It's marked paid. Cancel it only if it was never paid." };
    await prisma.invoice.update({ where: { id }, data: { status: "VOID" } });
    await hqLog(hq.email, "Cancelled invoice", inv.companyId, inv.number);
    revalidatePath(`/hq/companies/${inv.companyId}`);
    return { done: `${inv.number} cancelled.` };
  });
}

export async function saveInvoicePaymentText(_prev: HqResult, formData: FormData): Promise<HqResult> {
  const hq = await requireHqSession();
  const text = String(formData.get("invoicePaymentText") ?? "").trim().slice(0, 1500) || null;
  await asSystem("hq", () => prisma.hqSetting.upsert({ where: { id: "hq" }, update: { invoicePaymentText: text }, create: { id: "hq", invoicePaymentText: text } }));
  await hqLog(hq.email, "Changed invoice payment details");
  revalidatePath("/hq/settings");
  return { done: "Saved." };
}
