import { describe, expect, it } from "vitest";
import { nightRange, nightTime } from "@/lib/bookings/night-time";
import { clock } from "@/lib/time/clock";

describe("after-midnight staff times (audit D2)", () => {
  it("moves early hours onto the same night", () => {
    expect(nightTime("00:30")).toBe("24:30");
    expect(nightTime("05:59")).toBe("29:59");
    expect(nightTime("06:00")).toBe("06:00");
    expect(nightTime("19:00")).toBe("19:00");
    expect(nightTime("24:30")).toBe("24:30");
  });
  it("keeps the leaving time after the arrival time", () => {
    expect(nightRange("23:00", "01:00")).toEqual({ startTime: "23:00", endTime: "25:00" });
    expect(nightRange("00:30", "02:00")).toEqual({ startTime: "24:30", endTime: "26:00" });
    expect(nightRange("19:00", "21:00")).toEqual({ startTime: "19:00", endTime: "21:00" });
    expect(nightRange("20:00", "24:30")).toEqual({ startTime: "20:00", endTime: "24:30" });
  });
  it("shows stored times as clock times", () => {
    expect(clock("24:30")).toBe("00:30");
    expect(clock("26:00")).toBe("02:00");
    expect(clock("19:15")).toBe("19:15");
  });
});
