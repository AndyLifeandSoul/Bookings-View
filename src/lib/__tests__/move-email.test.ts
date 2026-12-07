import { describe, expect, it } from "vitest";
import { renderMoveConfirmation } from "@/lib/email/send-move-confirmation";

const base = {
  bookingRef: "DMN-ABC1234", customerName: "Jess Moved", date: new Date("2027-01-20T00:00:00Z"), startTime: "19:00", partySize: 4,
  manageToken: "tok", staffNotes: null as string | null, bookingType: { name: "Area Hire" },
  venue: { slug: "dv8", name: "DV8", email: "info@dv8.test", logoUrl: null, logoImageType: null, brandColorHex: null, address: null, phone: null },
};

describe("moved-booking emails", () => {
  it("confirmed booking with nothing paid gets the Manage button", () => {
    const r = renderMoveConfirmation({ ...base, status: "CONFIRMED" });
    expect(r.subject).toBe("Your booking at DV8 is confirmed (DMN-ABC1234)");
    expect(r.text).toContain("Manage your booking");
  });
  it("any mention of a deposit or payment means no Manage button", () => {
    for (const notes of ["Deposit £50.00 paid in the old system", "Deposit paid on DMN", "Deposit paid in person £50"]) {
      expect(renderMoveConfirmation({ ...base, status: "CONFIRMED", staffNotes: notes }).text).not.toContain("Manage your booking");
    }
  });
  it("enquiries get the enquiry version, with no Manage button", () => {
    const r = renderMoveConfirmation({ ...base, status: "ENQUIRY" });
    expect(r.subject).toBe("Your enquiry at DV8 (DMN-ABC1234)");
    expect(r.text).toContain("We've got your enquiry");
    expect(r.text).not.toContain("Manage your booking");
  });
});
