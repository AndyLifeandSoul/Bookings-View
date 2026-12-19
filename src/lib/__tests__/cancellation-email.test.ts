import { describe, expect, it, vi } from "vitest";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/email/send", () => ({
  sendVenueMail: vi.fn(async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
    return { ok: true };
  }),
}));
vi.mock("@/lib/email/log-message", () => ({ logOutboundEmail: vi.fn(async () => undefined) }));
vi.mock("@/lib/db/client", () => ({
  prisma: {
    booking: {
      findUnique: vi.fn(async () => ({
        id: "b1",
        customerName: "Amy",
        customerEmail: "amy@example.com",
        bookingRef: "DMN-15UKZZS",
        date: new Date("2026-12-11T00:00:00Z"),
        startTime: "18:00",
        venue: { name: "DV8", email: "info@dv8.test", logoUrl: null, logoImageType: null, brandColorHex: null, address: null, phone: null, slug: "dv8" },
      })),
    },
  },
}));

const { sendCancellationEmail } = await import("@/lib/email/send-cancellation");

describe("cancellation email when staff cancel", () => {
  it("goes out even for an imported DesignMyNight booking before 16 December", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    expect(await sendCancellationEmail("b1", { reason: "Asked to cancel by phone", refunded: true })).toBe("sent");
    vi.useRealTimers();
    expect(sent[0].subject).toBe("Your booking DMN-15UKZZS at DV8 is cancelled");
    expect(sent[0].text).toContain("Asked to cancel by phone");
    expect(sent[0].text).toContain("refunded");
  });

  it("tells someone who only had an enquiry that it wasn't taken, not that a booking was cancelled", async () => {
    sent.length = 0;
    expect(await sendCancellationEmail("b1", { reason: "We're fully booked that night.", wasEnquiry: true })).toBe("sent");
    expect(sent[0].subject).toBe("Your enquiry at DV8 for Friday 11 December");
    expect(sent[0].text).not.toMatch(/cancelled/i);
    expect(sent[0].text).toContain("isn't able to take it");
    expect(sent[0].text).toContain("fully booked");
  });
});
