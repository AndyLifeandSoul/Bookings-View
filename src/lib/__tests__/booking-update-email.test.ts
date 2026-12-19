import { describe, expect, it } from "vitest";
import { renderBookingUpdate } from "@/lib/email/send-booking-update";

const booking = {
  customerName: "Alice Jenkins",
  bookingRef: "CF-0042",
  manageToken: "tok123",
  date: new Date("2026-12-30T00:00:00Z"),
  startTime: "20:30",
  partySize: 6,
  bookingType: { name: "Table booking" },
  venue: { slug: "dv8", name: "The Copper Fox", email: "hello@copperfox.example", logoUrl: null, logoImageType: null, brandColorHex: null, address: null, phone: null },
};

describe("staff change email", () => {
  it("matches the email guests get when they change it themselves", () => {
    const r = renderBookingUpdate(booking);
    expect(r.subject).toBe("Your booking is updated (CF-0042) for The Copper Fox");
    expect(r.text).toContain("Your booking has been updated");
  });

  it("shows the new date, time and party size, with the manage link", () => {
    const r = renderBookingUpdate(booking);
    expect(r.text).toContain("Date: Wednesday 30 December");
    expect(r.text).toContain("Time: 20:30");
    expect(r.text).toContain("Party size: 6");
    expect(r.text).toContain("/manage-booking/tok123");
  });

  it("has no manage button when the booking has no manage link", () => {
    expect(renderBookingUpdate({ ...booking, manageToken: null }).text).not.toContain("Manage your booking");
  });
});
