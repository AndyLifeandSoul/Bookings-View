import { describe, expect, it } from "vitest";
import { actorLabel, cleanActedBy } from "@/lib/staff/actor";

describe("who made the change (audit S4)", () => {
  it("names the person on a shared venue login", () => {
    expect(actorLabel({ role: "STAFF", name: "Arriba bar" }, " Sophie ")).toBe("Sophie (Arriba bar)");
  });
  it("refuses a venue login change with no name", () => {
    expect(actorLabel({ role: "STAFF", name: "Arriba bar" }, "")).toBeNull();
    expect(actorLabel({ role: "STAFF", name: "Arriba bar" }, null)).toBeNull();
  });
  it("uses the personal login's own name for owners and managers", () => {
    expect(actorLabel({ role: "MANAGER", name: "Andy" }, undefined)).toBe("Andy");
  });
  it("cleans what was typed", () => {
    expect(cleanActedBy("<b>Sam</b>\n")).toBe("bSam/b");
    expect(cleanActedBy("x".repeat(60))?.length).toBe(40);
  });
});
