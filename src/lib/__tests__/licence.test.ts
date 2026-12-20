import { describe, expect, it } from "vitest";
import { daysLeft, monthlyPence, ownerReminder, pounds } from "../hq/licence";

const today = new Date("2027-01-10T15:00:00Z");
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const base = { licenceStatus: "ACTIVE", pricePerVenuePence: 10000, venuesBilled: null };

describe("licence", () => {
  it("counts days to paid-up date", () => {
    expect(daysLeft(d("2027-01-24"), today)).toBe(14);
    expect(daysLeft(d("2027-01-09"), today)).toBe(-1);
    expect(daysLeft(null, today)).toBeNull();
  });
  it("reminds 14 days before and after it passes", () => {
    expect(ownerReminder({ ...base, paidUntil: d("2027-01-25") }, today)).toBeNull();
    expect(ownerReminder({ ...base, paidUntil: d("2027-01-24") }, today)).toEqual({ kind: "due", days: 14 });
    expect(ownerReminder({ ...base, paidUntil: d("2027-01-09") }, today)).toEqual({ kind: "lapsed", days: -1 });
    expect(ownerReminder({ ...base, licenceStatus: "LAPSED", paidUntil: null }, today)).toEqual({ kind: "lapsed", days: null });
    expect(ownerReminder({ ...base, licenceStatus: "CANCELLED", paidUntil: d("2027-01-09") }, today)).toBeNull();
  });
  it("values the month", () => {
    expect(monthlyPence({ ...base, paidUntil: null }, 8)).toBe(80000);
    expect(monthlyPence({ ...base, venuesBilled: 3, paidUntil: null }, 8)).toBe(30000);
    expect(monthlyPence({ ...base, licenceStatus: "TRIAL", paidUntil: null }, 8)).toBe(0);
    expect(pounds(80000)).toBe("£800");
    expect(pounds(1050)).toBe("£10.50");
  });
});
