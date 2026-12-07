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

import { readSpecialDatesCsv } from "@/lib/import/special-dates-csv";

describe("special dates import (audit D10)", () => {
  it("reads closures, hours and UK dates", () => {
    const { rows, problems } = readSpecialDatesCsv("Venue,Date,Until,Opens,Closes,Note\nall,25/12/2026,26/12/2026,,,Christmas\ndv8,2026-12-18,,12:00,01:00,DJ\nArriba,2026-02-30,,,,Bad date");
    expect(problems).toEqual([]);
    expect(rows[0]).toMatchObject({ venueText: "all", dateFrom: "2026-12-25", dateTo: "2026-12-26", canBook: false, problem: null });
    expect(rows[1]).toMatchObject({ dateFrom: "2026-12-18", dateTo: "2026-12-18", canBook: true, startTime: "12:00", endTime: "01:00" });
    expect(rows[2].problem).toMatch(/not recognised/);
  });
  it("needs both times when open", () => {
    const { rows } = readSpecialDatesCsv("Venue,Date,Opens,Closes\ndv8,2026-12-18,12:00,");
    expect(rows[0].problem).toMatch(/both/);
  });
});

describe("DesignMyNight enquiries and nameless bookings", () => {
  it("brings New and In Progress across as enquiries", () => {
    const r = readBookingsCsv(`${HEAD}\n2026-12-20,19:00,6,Amy,B,a@b.com,In Progress\n2026-12-21,19:00,6,Cat,D,c@d.com,New`, "2026-12-03");
    expect(r.rows.map((x) => [x.status, x.skip])).toEqual([["ENQUIRY", null], ["ENQUIRY", null]]);
  });
  it("keeps a booking with no guest name", () => {
    const r = readBookingsCsv(`${HEAD}\n2026-12-20,19:00,12,,,,Complete`, "2026-12-03");
    expect(r.rows[0]).toMatchObject({ name: "No name given", skip: null, status: "CONFIRMED" });
  });
  it("keeps two bookings by the same guest at the same time apart", () => {
    const r = readBookingsCsv(`${HEAD}\n2026-12-11,14:00,6,Pen,J,p@j.com,Complete\n2026-12-11,14:00,5,Pen,J,p@j.com,Complete\n2026-12-12,14:00,5,Pen,J,p@j.com,Complete`, "2026-12-03");
    const [a, b, c] = r.rows.map((x) => x.ref!);
    expect(b).toBe(`${a}-2`);
    expect(c).not.toContain("-2");
    expect(a).toMatch(/^DMN-[^-]+$/);
  });
});
