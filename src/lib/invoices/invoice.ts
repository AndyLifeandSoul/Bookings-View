/**
 * Invoice maths for HQ. Pure: no database. Periods are calendar-month
 * style (the day after the last one paid, for a month), totals in pence.
 */
export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPence: number;
}

export const SELLER = {
  name: "Appright Ltd",
  trading: "Book Me In",
  address: ["405 Ford Green Road", "Stoke-on-Trent", "ST6 8LX"],
  email: "hello@appright.co.uk",
  footer: "Book Me In is operated by Appright Ltd, registered in England and Wales, company number 17477022. Registered office: 405 Ford Green Road, Stoke-on-Trent, England, ST6 8LX.",
};

export const DEFAULT_DUE_DAYS = 14;

const DAY = 24 * 60 * 60 * 1000;
export const utcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const addDays = (d: Date, n: number) => new Date(utcDay(d).getTime() + n * DAY);

/** One month from start: the day before the same date next month. */
export function monthEnd(start: Date): Date {
  const s = utcDay(start);
  const next = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate()));
  // 31 Jan + 1 month overflows into March; clamp to the last day of February.
  if (next.getUTCDate() !== s.getUTCDate()) return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 2, 0));
  return addDays(next, -1);
}

/** The next period to bill: from the day after paidUntil, or from today when nothing is paid yet. */
export function nextPeriod(paidUntil: Date | null, today: Date): { start: Date; end: Date } {
  const start = paidUntil && utcDay(paidUntil) >= addDays(today, -31) ? addDays(paidUntil, 1) : utcDay(today);
  return { start, end: monthEnd(start) };
}

export function lineTotal(l: InvoiceLine): number {
  return Math.round(l.quantity * l.unitPence);
}

export function invoiceTotal(lines: InvoiceLine[]): number {
  return lines.reduce((s, l) => s + lineTotal(l), 0);
}

/** "BMI-0007" after "BMI-0006". */
export function nextInvoiceNumber(last: string | null): string {
  const n = last ? Number(last.replace(/\D/g, "")) || 0 : 0;
  return `BMI-${String(n + 1).padStart(4, "0")}`;
}

export function isOverdue(status: string, dueOn: Date, today: Date): boolean {
  return status === "SENT" && utcDay(dueOn) < utcDay(today);
}

export function invoiceStatusLabel(status: string, dueOn: Date, today: Date): string {
  if (isOverdue(status, dueOn, today)) return "Overdue";
  return status === "PAID" ? "Paid" : status === "VOID" ? "Cancelled" : "Sent";
}

export const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const fmtMoney = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
