import { describe, expect, it } from "vitest";
import { customerReplyAddress, newReplyToken, parseReplyAddress, venueReplyAddress } from "../reply-address";

describe("relay addresses", () => {
  it("makes 24-character random tokens", () => {
    const a = newReplyToken();
    const b = newReplyToken();
    expect(a).toMatch(/^[a-z2-7]{24}$/);
    expect(a).not.toBe(b);
  });

  it("round-trips both sides", () => {
    const t = newReplyToken();
    expect(customerReplyAddress(t)).toBe(`c-${t}@reply.bookmein.now`);
    expect(parseReplyAddress(customerReplyAddress(t))).toEqual({ side: "c", token: t });
    expect(parseReplyAddress(venueReplyAddress(t))).toEqual({ side: "v", token: t });
  });

  it("ignores case and display names", () => {
    const t = newReplyToken();
    expect(parseReplyAddress(`"Jo via Book Me In" <V-${t.toUpperCase()}@Reply.BookMeIn.now>`)).toEqual({ side: "v", token: t });
  });

  it("refuses anything that isn't ours", () => {
    const t = newReplyToken();
    expect(parseReplyAddress(`c-${t}@reply.example.com`)).toBeNull();
    expect(parseReplyAddress(`x-${t}@reply.bookmein.now`)).toBeNull();
    expect(parseReplyAddress(`c-short@reply.bookmein.now`)).toBeNull();
    expect(parseReplyAddress(`bookings@bookmein.now`)).toBeNull();
  });
});
