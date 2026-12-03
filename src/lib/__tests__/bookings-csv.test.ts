import { describe, expect, it } from "vitest";
import { readBookingsCsv } from "@/lib/import/bookings-csv";

const HEAD = "Date (yyyy-mm-dd),Time (hh:mm),Num People,First Name,Last Name,Email,Status";

describe("DesignMyNight import", () => {
  it("reads a booking and gives it a stable reference", () => {
    const csv = `${HEAD}\n2026-12-20,19:30,4,Amy,Bosson,amy@example.com,Confirmed`;
    const a = readBookingsCsv(csv, "2026-12-03");
    const b = readBookingsCsv(csv, "2026-12-03");
    expect(a.problems).toEqual([]);
    expect(a.rows[0]).toMatchObject({ name: "Amy Bosson", dateStr: "2026-12-20", startTime: "19:30", partySize: 4, skip: null });
    expect(a.rows[0].ref).toMatch(/^DMN-/);
    expect(a.rows[0].ref).toBe(b.rows[0].ref);
  });
  it("keeps after-midnight starts on the same night (audit D2)", () => {
    const r = readBookingsCsv(`${HEAD}\n2026-12-20,00:30,2,Jo,Smith,jo@example.com,Confirmed`, "2026-12-03");
    expect(r.rows[0].startTime).toBe("24:30");
  });
  it("skips cancelled and past bookings", () => {
    const r = readBookingsCsv(`${HEAD}\n2026-12-20,19:00,2,A,B,a@b.com,Cancelled\n2026-11-01,19:00,2,C,D,c@d.com,Confirmed`, "2026-12-03");
    expect(r.rows.map((x) => x.skip)).toEqual(["Cancelled or lost", "Date has passed"]);
  });
});
