import { describe, expect, it } from "vitest";
import { invoiceTotal, isOverdue, monthEnd, nextInvoiceNumber, nextPeriod } from "../invoices/invoice";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe("invoices", () => {
  it("runs a month from the start date", () => {
    expect(iso(monthEnd(d("2027-01-01")))).toBe("2027-01-31");
    expect(iso(monthEnd(d("2027-01-15")))).toBe("2027-02-14");
    expect(iso(monthEnd(d("2027-01-31")))).toBe("2027-02-28");
  });
  it("bills from the day after paid-up, or from today", () => {
    const p = nextPeriod(d("2027-01-31"), d("2027-01-20"));
    expect([iso(p.start), iso(p.end)]).toEqual(["2027-02-01", "2027-02-28"]);
    const q = nextPeriod(null, d("2027-01-20"));
    expect([iso(q.start), iso(q.end)]).toEqual(["2027-01-20", "2027-02-19"]);
    // Long lapsed: start again from today rather than billing old months.
    expect(iso(nextPeriod(d("2026-06-30"), d("2027-01-20")).start)).toBe("2027-01-20");
  });
  it("totals and numbers", () => {
    expect(invoiceTotal([{ description: "x", quantity: 3, unitPence: 10000 }, { description: "y", quantity: 1, unitPence: 2550 }])).toBe(32550);
    expect(nextInvoiceNumber(null)).toBe("BMI-0001");
    expect(nextInvoiceNumber("BMI-0041")).toBe("BMI-0042");
  });
  it("is overdue only when sent and past due", () => {
    expect(isOverdue("SENT", d("2027-01-19"), d("2027-01-20"))).toBe(true);
    expect(isOverdue("SENT", d("2027-01-20"), d("2027-01-20"))).toBe(false);
    expect(isOverdue("PAID", d("2027-01-01"), d("2027-01-20"))).toBe(false);
  });
});
