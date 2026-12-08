import { describe, expect, it } from "vitest";
import { emailKind } from "@/lib/email/email-kinds";

describe("email tracker kinds", () => {
  it("uses the saved kind when there is one", () => {
    expect(emailKind({ kind: "reminder", subject: "Anything at all" })).toBe("reminder");
  });
  it("works out older emails from their subject", () => {
    expect(emailKind({ subject: "You're booked in at DV8 (DV8-091266)" })).toBe("confirmation");
    expect(emailKind({ subject: "Your booking is confirmed (DV8-181267) for DV8" })).toBe("confirmation");
    expect(emailKind({ subject: "Your booking at DV8 is confirmed (DMN-0L1V9CS)" })).toBe("moved_confirmation");
    expect(emailKind({ subject: "Reminder: your booking at DV8 (DV8-081261)" })).toBe("reminder");
    expect(emailKind({ subject: "We've received your enquiry DV8-111254 for DV8" })).toBe("enquiry_received");
    expect(emailKind({ subject: "Your booking DMN-15UKZZS at DV8 is cancelled" })).toBe("cancellation");
    expect(emailKind({ subject: "Re: your booking DMN-0L1V9CS at DV8" })).toBe("reply");
    expect(emailKind({ subject: "Thanks for visiting DV8" })).toBe("thank_you");
    expect(emailKind({ subject: "Something the venue wrote" })).toBe("other");
  });
});
