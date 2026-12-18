import { describe, expect, it } from "vitest";
import { isAutomatic, isFromVenue, isSpamOrVirus, relayExpired } from "../relay-rules";

const headers = (h: Record<string, string>) => (name: string) => h[name.toLowerCase()];
const pass = { spfVerdict: { status: "PASS" }, dkimVerdict: { status: "PASS" }, dmarcVerdict: { status: "PASS" } };

describe("relay window", () => {
  const booking = new Date("2027-01-08T00:00:00Z");
  it("still relays on the 30th day after the booking", () => {
    expect(relayExpired(booking, new Date("2027-02-07T23:00:00Z"))).toBe(false);
  });
  it("stops after that", () => {
    expect(relayExpired(booking, new Date("2027-02-08T00:00:01Z"))).toBe(true);
  });
  it("relays before the booking too", () => {
    expect(relayExpired(booking, new Date("2026-12-20T12:00:00Z"))).toBe(false);
  });
});

describe("automatic replies", () => {
  it("skips anything with Auto-Submitted other than no", () => {
    expect(isAutomatic(headers({ "auto-submitted": "auto-replied" }))).toBe(true);
    expect(isAutomatic(headers({ "auto-submitted": "auto-generated" }))).toBe(true);
    expect(isAutomatic(headers({ "auto-submitted": "no" }))).toBe(false);
  });
  it("skips bulk and list mail and older auto-reply markers", () => {
    expect(isAutomatic(headers({ precedence: "bulk" }))).toBe(true);
    expect(isAutomatic(headers({ "x-autoreply": "yes" }))).toBe(true);
  });
  it("passes a normal reply", () => {
    expect(isAutomatic(headers({ subject: "Re: your booking" }))).toBe(false);
  });
});

describe("spam and viruses", () => {
  it("drops either verdict failing", () => {
    expect(isSpamOrVirus({ spamVerdict: { status: "FAIL" } })).toBe(true);
    expect(isSpamOrVirus({ virusVerdict: { status: "FAIL" } })).toBe(true);
    expect(isSpamOrVirus({ spamVerdict: { status: "PASS" }, virusVerdict: { status: "PASS" } })).toBe(false);
  });
});

describe("only the venue can write to the guest", () => {
  const venueEmails = ["dv8@lifeandsoul.ltd", "alerts@lifeandsoul.ltd"];
  it("accepts the venue's own addresses and its domain", () => {
    expect(isFromVenue({ from: "DV8@lifeandsoul.ltd", venueEmails, receipt: pass })).toBe(true);
    expect(isFromVenue({ from: "manager@lifeandsoul.ltd", venueEmails, receipt: pass })).toBe(true);
  });
  it("refuses anyone else", () => {
    expect(isFromVenue({ from: "someone@evil.example", venueEmails, receipt: pass })).toBe(false);
    expect(isFromVenue({ from: undefined, venueEmails, receipt: pass })).toBe(false);
  });
  it("doesn't treat a webmail domain as the venue's", () => {
    expect(isFromVenue({ from: "anyone@gmail.com", venueEmails: ["venue@gmail.com"], receipt: pass })).toBe(false);
    expect(isFromVenue({ from: "venue@gmail.com", venueEmails: ["venue@gmail.com"], receipt: pass })).toBe(true);
  });
  it("refuses a faked sender", () => {
    expect(isFromVenue({ from: "dv8@lifeandsoul.ltd", venueEmails, receipt: { spfVerdict: { status: "FAIL" }, dkimVerdict: { status: "FAIL" } } })).toBe(false);
    expect(isFromVenue({ from: "dv8@lifeandsoul.ltd", venueEmails, receipt: { ...pass, dmarcVerdict: { status: "FAIL" } } })).toBe(false);
  });
});
