import { describe, expect, it } from "vitest";
import { chatAvailable, hqWatching, withinChatHours } from "../support/hours";

describe("support hours", () => {
  it("opens chat Monday to Friday 10:30 to 15:30 UK time", () => {
    expect(withinChatHours(new Date("2027-01-11T10:30:00Z"))).toBe(true); // Mon, GMT
    expect(withinChatHours(new Date("2027-01-11T10:29:00Z"))).toBe(false);
    expect(withinChatHours(new Date("2027-01-11T15:30:00Z"))).toBe(false);
    expect(withinChatHours(new Date("2027-01-16T12:00:00Z"))).toBe(false); // Sat
    // British summer time: 10:30 BST is 09:30 UTC.
    expect(withinChatHours(new Date("2027-06-14T09:30:00Z"))).toBe(true);
    expect(withinChatHours(new Date("2027-06-14T14:45:00Z"))).toBe(false);
  });
  it("needs HQ online as well", () => {
    expect(chatAvailable(false, new Date("2027-01-11T12:00:00Z"))).toBe(false);
    expect(chatAvailable(true, new Date("2027-01-11T12:00:00Z"))).toBe(true);
  });
  it("counts HQ as watching for two minutes", () => {
    const now = new Date("2027-01-11T12:00:00Z");
    expect(hqWatching(new Date("2027-01-11T11:58:30Z"), now)).toBe(true);
    expect(hqWatching(new Date("2027-01-11T11:57:00Z"), now)).toBe(false);
    expect(hqWatching(null, now)).toBe(false);
  });
});
