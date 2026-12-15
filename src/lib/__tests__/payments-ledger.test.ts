import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: {} }));

import { ledgerStatus, matchesStatus, netPence, totals, ukDayStart, whatFor, type LedgerRow } from "@/lib/reports/payments-ledger";

describe("payments ledger", () => {
  it("names what a payment was for", () => {
    expect(whatFor({ purpose: "DEPOSIT", isAmendment: false, stageLabel: null })).toBe("Deposit");
    expect(whatFor({ purpose: "FULL", isAmendment: false, stageLabel: null })).toBe("Paid in full");
    expect(whatFor({ purpose: "DEPOSIT", isAmendment: true, stageLabel: null })).toBe("Extra guests");
    expect(whatFor({ purpose: "DEPOSIT", isAmendment: false, stageLabel: "Final balance" })).toBe("Final balance");
  });

  it("works out status from the provider's status and refunds", () => {
    expect(ledgerStatus("CAPTURED", 5000, 0)).toBe("Paid");
    expect(ledgerStatus("CAPTURED", 5000, 2000)).toBe("Part refunded");
    expect(ledgerStatus("REFUNDED", 5000, 5000)).toBe("Refunded");
    expect(ledgerStatus("CREATED", 5000, 0)).toBe("Awaiting payment");
    expect(ledgerStatus("AUTHORIZED", 5000, 0)).toBe("Card held");
    expect(ledgerStatus("FAILED", 5000, 0)).toBe("Failed");
    expect(ledgerStatus("CANCELLED", 5000, 0)).toBe("Cancelled");
  });

  it("only counts money actually kept as net", () => {
    expect(netPence("Paid", 5000, 0)).toBe(5000);
    expect(netPence("Part refunded", 5000, 2000)).toBe(3000);
    expect(netPence("Refunded", 5000, 5000)).toBe(0);
    expect(netPence("Awaiting payment", 5000, 0)).toBe(0);
  });

  it("filters by status the way staff mean it", () => {
    expect(matchesStatus("paid", "Part refunded")).toBe(true);
    expect(matchesStatus("refunded", "Part refunded")).toBe(true);
    expect(matchesStatus("paid", "Refunded")).toBe(false);
    expect(matchesStatus("awaiting", "Card held")).toBe(true);
    expect(matchesStatus("failed", "Cancelled")).toBe(true);
  });

  it("adds up taken, refunded, net and awaiting", () => {
    const row = (status: LedgerRow["status"], amount: number, refunded: number) => ({ status, amountPence: amount, refundedPence: refunded, netPence: netPence(status, amount, refunded) }) as LedgerRow;
    expect(totals([row("Paid", 5000, 0), row("Part refunded", 4000, 1000), row("Awaiting payment", 2500, 0), row("Failed", 9999, 0)])).toEqual({
      takenPence: 9000,
      refundedPence: 1000,
      netPence: 8000,
      awaitingPence: 2500,
      count: 4,
    });
  });

  it("starts a UK day at UK midnight, summer and winter", () => {
    expect(ukDayStart("2026-12-14").toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(ukDayStart("2026-07-01").toISOString()).toBe("2026-06-30T23:00:00.000Z");
  });
});
