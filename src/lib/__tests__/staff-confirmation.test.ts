import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: { to: string; subject: string }[] = [];
vi.mock("@/lib/email/send", () => ({
  sendVenueMail: vi.fn(async (m: { to: string; subject: string }) => {
    sent.push({ to: m.to, subject: m.subject });
    return { ok: true };
  }),
}));
vi.mock("@/lib/email/log-message", () => ({ logOutboundEmail: vi.fn(async () => undefined) }));
vi.mock("@/lib/db/client", () => ({ prisma: {} }));

const { sendBookingConfirmationEmail } = await import("@/lib/email/send-booking-confirmation");

const base = {
  venue: { slug: "dv8", name: "DV8", email: "info@dv8.test", logoUrl: null, logoImageType: null, brandColorHex: null, address: null, phone: null },
  bookingId: "b1",
  customerName: "Amy",
  customerEmail: "amy@example.com",
  date: new Date("2026-12-11T00:00:00Z"),
  startTime: "18:00",
  partySize: 3,
  isEnquiry: false,
  bookingTypeName: "Food",
  manageToken: "tok",
};

describe("confirmation when staff confirm an enquiry", () => {
  beforeEach(() => {
    sent.length = 0;
  });
  it("a booking made in BookMeIn gets its confirmation", async () => {
    expect(await sendBookingConfirmationEmail({ ...base, bookingRef: "DV8-111254", decidedHere: true })).toBe("sent");
    expect(sent[0].subject).toContain("is confirmed");
  });
  it("an imported DesignMyNight enquiry confirmed here still gets one before 16 December", async () => {
    expect(await sendBookingConfirmationEmail({ ...base, bookingRef: "DMN-15UKZZS", decidedHere: true })).toBe("sent");
  });
  it("automatic sends for DesignMyNight bookings stay off until then", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    expect(await sendBookingConfirmationEmail({ ...base, bookingRef: "DMN-15UKZZS" })).toBe("skipped");
    vi.useRealTimers();
    expect(sent).toHaveLength(0);
  });
});
